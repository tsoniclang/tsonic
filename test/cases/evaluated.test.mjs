// The compiler evaluates the calls of the cases about texts, lists, maps, slices, loops, records and unions, and gets what a program gets.
import assert from "node:assert/strict";
import { test } from "node:test";
import { current } from "./current.mjs";
import { projectOf, readCases } from "./read.mjs";

const groups = ["closures", "lists", "loops", "maps", "slices", "text", "records", "unions", "results"];
const quoted = value => JSON.stringify(value);

// A literal with this type, or null if the type is not a plain one.
function literal(value, type) {
    if (value === null) return "null";
    if (typeof value === "boolean" || typeof value === "string") return typeof value === "string" ? quoted(value) : String(value);
    const written = typeof value === "number" ? String(value) : value.integer ?? value.float;
    if (written === undefined || /[a-z]{2}/i.test(written)) return null;
    return /^float/.test(type) && !/[.e]/.test(written) ? written + ".0" : written;
}

const list = (value, type) => type.endsWith("[]")
    ? value.every(item => literal(item, type) !== null) ? "[" + value.map(item => literal(item, type)).join(", ") + "]" : null
    : null;
const written = (value, type) => Array.isArray(value) ? list(value, type) : literal(value, type);

// The parameters of the exported function with this name, and its result.
function header(text, name) {
    const found = new RegExp(`export function ${name}\\(([^()]*)\\): ([^{]*) \\{`).exec(text);
    if (found === null) return null;
    const inputs = found[1] === "" ? [] : found[1].split(", ").map(part => part.split(": ")[1]);
    return { inputs, result: found[2] };
}

function check(text, { call, with: given = [], gives, throws }, index) {
    const types = header(text, call);
    if (types === null || types.inputs.length !== given.length) return null;
    const inputs = given.map((value, i) => written(value, types.inputs[i]));
    const expected = throws === undefined ? literal(gives ?? null, types.result) : quoted(throws);
    if (inputs.includes(null) || expected === null || Array.isArray(gives) || (gives === undefined && throws === undefined)) return null;
    const use = `${call}(${inputs.join(", ")})`;
    const missing = types.result.endsWith("| null") && expected !== "null" ? "value === null || " : "";
    const wrong = `if (${missing}value !== ${expected}) throw new Error("wrong");`;
    const body = throws === undefined ? `const value = ${use}; ${wrong}`
        : `let value = ""; try { ${use}; } catch (error) { value = error.message; } ${wrong}`;
    return `function check${index}(): boolean { ${body} return true; }\nconst checked${index}: boolean = check${index}();\n`;
}

// They count with an `Atomic`, go through a generator or start a task, which the compiler does not evaluate.
const skipped = ["lists/release:the-last-one-comes-first", "loops/indexed:the-order-of-the-calls", "maps/release:the-order",
    "lists/parts:the-release-of-what-is-left", "lists/parts:a-default-before-a-missing-position",
    "lists/parts:a-later-value-fails", "lists/parts:a-new-array-that-is-long-enough",
    "records/parts:the-order-of-release-of-names", "records/parts:a-default-that-fails-releases-everything",
    "records/inputs:the-order-of-release", "records/inputs:a-generator",
    "loops/parts:a-generator-gives-new-values", "loops/parts:a-generator-and-a-rest", "loops/parts:the-order-of-release-of-new-items",
    "records/instances:an-error-of-a-release-that-only-an-instance-knows",
    "records/instances:a-protected-region-in-a-handler-that-only-an-instance-reaches"];

test("the calls of cases have the same results in the compiler", async () => {
    const wrong = [];
    let count = 0;
    for (const { name, content } of await readCases(groups)) {
        if (content.calls === undefined || content.source === undefined || skipped.includes(name)) continue;
        const project = projectOf(content);
        const text = project.modules[0].text ?? Buffer.from(project.modules[0].bytes).toString();
        const checks = content.calls.map((row, index) => check(text, row, index)).filter(row => row !== null);
        if (checks.length === 0) continue;
        count += checks.length;
        const bytes = Buffer.from(text + "\n" + checks.join(""));
        const outcome = current.check({ ...project, modules: [{ ...project.modules[0], bytes }] });
        if (outcome.accepted === undefined) wrong.push(name + " " + JSON.stringify(outcome.refused ?? outcome));
    }
    assert.deepEqual(wrong, []);
    assert.ok(count > 100, count + " calls");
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
