// The compiler evaluates the calls of the cases, and gets what a program gets.
import assert from "node:assert/strict";
import { test } from "node:test";
import { current } from "./current.mjs";
import { projectOf, readCases } from "./read.mjs";

const quoted = value => JSON.stringify(value);
const float = type => /^float(32|64)/.test(type);

// The value as an expression of this type, or null if a case has no text for it.
function literal(value, type) {
    if (value === null) return "null";
    if (typeof value === "string") return quoted(value);
    if (typeof value === "boolean") return String(value);
    if (Array.isArray(value)) {
        const items = value.map(item => literal(item, type.replace(/\[\w*\]$/, "")));
        return items.includes(null) ? null : "[" + items.join(", ") + "]";
    }
    const text = typeof value === "number" ? String(value) : value.integer ?? value.float;
    if (text === undefined) return null;
    const whole = float(type) && !/[.eIN]/.test(text) ? text + ".0" : text;
    const special = { NaN: "0.0 / 0.0", Infinity: "1.0 / 0.0", "-Infinity": "-1.0 / 0.0" }[text];
    return special === undefined ? whole : `${type.startsWith("float32") ? "float32" : "float64"}(${special})`;
}

// Whether the place does not have the value.
function differs(place, value, type) {
    if (Array.isArray(value)) {
        const item = type.replace(/\[\w*\]$/, "");
        return [`${place}.length !== ${value.length}`, ...value.map((part, i) => differs(`${place}[${i}]`, part, item))].join(" || ");
    }
    const missing = value !== null && /\bnull\b/.test(type) ? place + " === null || " : "";
    if (value?.float === "NaN") return `${missing}${place} === ${place}`;
    const zero = value?.float === "-0" ? ` || 1.0 / ${place} > 0.0` : "";
    const arms = type.split("|").map(arm => arm.trim()).filter(arm => arm !== "null");
    if (arms.length > 1 && value !== null) {
        const arm = arms.includes(typeof value) ? typeof value : arms.find(name => /^(u?int|float)/.test(name));
        return `!is<${arm}>(${place}) || ${place} !== ${literal(value, arm)}`;
    }
    return `${missing}${place} !== ${literal(value, type)}${zero}`;
}

// The parts of a text between commas that stand in no brackets.
function partsOf(text) {
    const parts = [];
    let depth = 0, start = 0;
    for (let i = 0; i <= text.length; i += 1) {
        if (i === text.length || text[i] === "," && depth === 0) { parts.push(text.slice(start, i).trim()); start = i + 1; }
        else if ("([{<".includes(text[i])) depth += 1;
        else if (")]}>".includes(text[i]) && text[i - 1] !== "=") depth -= 1;
    }
    return parts.filter(part => part !== "");
}

// The types of the inputs of a function, and that of its result if it is written.
function header(text, name) {
    const found = new RegExp(`function ${name}\\s*\\(`).exec(text);
    if (found === null) return null;
    const start = found.index + found[0].length;
    let end = start;
    for (let depth = 1; depth > 0; end += 1) depth += { "(": 1, ")": -1 }[text[end]] ?? 0;
    const inputs = partsOf(text.slice(start, end - 1)).map(part => /^[^:=]*:\s*([^=]*)/.exec(part)?.[1].trim() ?? "");
    const result = /^\s*:\s*([^{]*)/.exec(text.slice(end))?.[1].trim() ?? "";
    const alias = /^\w+$/.test(result) ? new RegExp(`type ${result}\\s*=([^;]*);`).exec(text) : null;
    return { inputs, result: alias?.[1].trim() ?? result };
}

// A function that calls the case and compares, and a constant that asks for it.
function check(types, { call, with: given = [], gives, throws }, index) {
    const use = `${call}(${given.map((value, i) => literal(value, types.inputs[i] ?? "")).join(", ")})`;
    const answer = "answer" + index, wrong = condition => `if (${condition}) throw new Error("wrong");`;
    const body = throws !== undefined ? `let ${answer} = ""; try { ${use}; } catch (error) { ${answer} = error.message; } ${wrong(answer + " !== " + quoted(throws))}`
        : gives === undefined ? use + ";" : `const ${answer} = ${use}; ${wrong(differs(answer, gives, types.result))}`;
    return `function check${index}(): boolean { ${body} return true; }\nconst checked${index}: boolean = check${index}();\n`;
}

// Why the compiler does not evaluate a call. Every call that it leaves out is of one of these cases or files.
const left = [
    ["It counts with an `Atomic`, which is only at run time.", [
        "failure/waiting:finalizer-gives-owner-away-1",
        "failure/waiting:finalizer-gives-owner-away-2",
        "failure/waiting:waiting-result-inner-leaves-1",
        "failure/waiting:waiting-result-inner-leaves-2",
        "failure/waiting:waiting-result-inner-leaves-5",
        "failure/waiting:waiting-result-inner-leaves-7",
        "lists/parts:a-default-before-a-missing-position",
        "lists/parts:a-later-value-fails",
        "lists/parts:a-new-array-that-is-long-enough",
        "lists/parts:the-release-of-what-is-left",
        "lists/release:the-last-one-comes-first",
        "loops/indexed:the-order-of-the-calls",
        "loops/parts:the-order-of-release-of-new-items",
        "maps/release:the-order",
        "records/inputs:the-order-of-release",
        "records/parts:a-default-that-fails-releases-everything",
        "records/parts:the-order-of-release-of-names",
        "records/places:the-old-value-ends",
    ]],
    ["A generator runs only at run time.", [
        "loops/parts:a-generator-and-a-rest",
        "loops/parts:a-generator-gives-new-values",
        "records/inputs:a-generator",
    ]],
    ["A task runs only at run time.", [
        "records/instances:a-protected-region-in-a-handler-that-only-an-instance-reaches",
        "records/instances:an-error-of-a-release-that-only-an-instance-knows",
    ]],
    ["A pattern is matched only at run time.", ["patterns/results"]],
    ["An `Unknown` is made only at run time.", ["unknown/values"]],
];

// The findings of a program with the case and a constant for each of its calls.
function evaluated(content) {
    const project = projectOf(content), [instance, module] = project.roots[0];
    const root = project.modules.find(row => row.instance === instance && row.module === module);
    const checks = content.calls.map((row, index) => {
        const types = project.modules.map(({ text }) => text === null ? null : header(text, row.call)).find(found => found !== null);
        return check(types ?? { inputs: [], result: "" }, row, index);
    });
    const bytes = Buffer.from(root.text + "\n" + checks.join(""));
    const outcome = current.check({ ...project, modules: project.modules.map(row => row === root ? { ...row, bytes } : row) });
    if (outcome.accepted === undefined && outcome.refused === undefined) throw new Error(JSON.stringify(outcome));
    return (outcome.refused ?? []).map(({ code, start, end }) => ({ code, at: bytes.toString().slice(start, end) }));
}

test("every call of a case has the same result in the compiler, or a reason why it is left out", async () => {
    const reasons = new Set(left.flatMap(([, names]) => names)), used = new Set(), wrong = [];
    let count = 0;
    for (const { name, content } of await readCases()) {
        if (content.calls === undefined) continue;
        const reason = [name, name.split(":")[0]].find(row => reasons.has(row));
        let findings;
        try { findings = evaluated(content); } catch (error) { wrong.push(name + " " + error.message); continue; }
        count += content.calls.length;
        for (const { code, at } of findings) {
            if (code === "CONST03" && /^checked\d+$/.test(at) && reason !== undefined) {
                used.add(reason);
                count -= 1;
            } else wrong.push(`${name} ${code} at ${at}`);
        }
    }
    assert.deepEqual(wrong, []);
    assert.deepEqual([...reasons].filter(name => !used.has(name)), [], "entries without a call that is left out");
    assert.ok(count > 1400, count + " calls");
});

// Numbers that repeat from run to run.
function* bits(seed) {
    let state = seed;
    while (true) {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        const high = state;
        state = (Math.imul(state ^ (state >>> 15), 1664525) + 1013904223) >>> 0;
        yield [high, state];
    }
}

const view = new DataView(new ArrayBuffer(8));
function double([high, low]) { view.setUint32(0, high); view.setUint32(4, low); return view.getFloat64(0); }
function single([high]) { view.setUint32(0, high); return view.getFloat32(0); }

// The fewest digits that are read as the same number of 32 bits.
function shortSingle(value) {
    for (let digits = 1; digits < 10; digits += 1) {
        const text = value.toPrecision(digits);
        if (Math.fround(Number(text)) === value) return String(Number(text));
    }
    return String(value);
}

test("a number as text has the digits of JavaScript, and is read back as the same number", () => {
    const random = bits(20261223), rows = [];
    const add = (type, value, text) => {
        if (Number.isFinite(value)) rows.push(`    if (shown${type}("${text}") !== "${text}") throw new Error("${text}");`);
    };
    for (const value of [1, 10, 1e21, 1e20, 1e-6, 1e-7, 5e-324, 2 ** 1023, 2 ** -1022, 2 ** 53, 2 ** 89, 9007199254740993, 4.35, 0.3]) add("Double", value, String(value));
    for (let i = 0; i < 600; i += 1) {
        const pair = random.next().value, wide = double(pair), narrow = single(pair);
        add("Double", wide, String(wide));
        add("Double", pair[0] / 1000, String(pair[0] / 1000));
        add("Single", narrow, Number.isFinite(narrow) ? shortSingle(narrow) : "");
    }
    const parts = [];
    for (let i = 0; i < rows.length; i += 100) {
        parts.push(`function check${i}(): boolean {\n${rows.slice(i, i + 100).join("\n")}\n    return true;\n}\nconst checked${i}: boolean = check${i}();`);
    }
    const text = `function shownDouble(text: string): string { const value = float64.parse(text); return value === null ? "none" : \`\${value}\`; }
function shownSingle(text: string): string { const value = float32.parse(text); return value === null ? "none" : \`\${value}\`; }
${parts.join("\n")}
export function run(): void {}`;
    const outcome = current.check(projectOf({ source: text, library: true }));
    assert.deepEqual(outcome, { accepted: ["run"] });
});
