import { basename } from "node:path/posix";
import ts from "typescript";
import { current } from "./current.mjs";
import { projectOf } from "./read.mjs";

const quoted = value => JSON.stringify(value);
const float = type => /^(?:b?float16|float32|float64)/.test(type);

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
    return special === undefined ? whole : `${type.match(/^(?:b?float16|float32|float64)/)?.[0] ?? "float64"}(${special})`;
}

// Whether the place does not have the value.
function differs(place, value, type) {
    if (Array.isArray(value)) {
        const item = type.replace(/\[\w*\]$/, "");
        return [`${place}.slice(0).count !== ${value.length}`, ...value.map((part, i) => differs(`${place}[${i}]`, part, item))].join(" || ");
    }
    const missing = value !== null && /\bnull\b/.test(type) ? place + " === null || " : "";
    if (value?.float === "NaN") return `${missing}${place} === ${place}`;
    const zero = value?.float === "-0" ? ` || 1.0 / ${place} > 0.0` : "";
    const arms = type.split("|").map(arm => arm.trim()).filter(arm => arm !== "null");
    if (arms.length > 1 && value !== null) {
        const arm = arms.includes(typeof value) ? typeof value : arms.find(name => /^(u?int|b?float)/.test(name));
        return `!is<${arm}>(${place}) || ${place} !== ${literal(value, arm)}`;
    }
    return `${missing}${place} !== ${literal(value, type)}${zero}`;
}

// The declared types of the inputs and the result of the function with this name in one of these texts. The interface of the
// compiler has no signatures, and the syntax of a declaration is that of TypeScript.
function declared(texts, name) {
    for (const text of texts) {
        const file = ts.createSourceFile("case.ts", text, ts.ScriptTarget.Latest), written = node => node === undefined ? "" : node.getText(file);
        const found = file.statements.find(row => ts.isFunctionDeclaration(row) && row.name?.text === name && row.body !== undefined);
        if (found === undefined) continue;
        const result = written(found.type), alias = file.statements.find(row => ts.isTypeAliasDeclaration(row) && row.name.text === result);
        const inputs = found.parameters.map(({ type }) => {
            const mutable = type !== undefined && ts.isTypeReferenceNode(type) && written(type.typeName) === "mut";
            return { mutable, type: written(mutable ? type.typeArguments[0] : type) };
        });
        const type = alias?.type ?? found.type;
        const task = type && ts.isTypeReferenceNode(type) && written(type.typeName) === "Task";
        return { inputs, local: text === texts[0], result: written(type), task };
    }
    throw new Error("no function " + name);
}

// A function that calls the case and compares, and a constant that asks for it.
function check(types, { call, with: given = [], gives, throws }, index) {
    const locals = [];
    const inputs = given.map((value, i) => {
        const { type = "", mutable } = types.inputs[i] ?? {};
        const input = literal(value, type);
        if (!mutable) return input;
        locals.push(`let input${i}: ${type} = ${input};`);
        return "input" + i;
    });
    const use = `${call}(${inputs.join(", ")})`;
    const answer = "answer" + index, wrong = condition => `if (${condition}) throw new Error("wrong");`;
    // A task cannot be evaluated, and comparing the task with its eventual result is ill-typed.
    let body = use + ";";
    if (throws !== undefined) {
        body = `let ${answer}: string | null = null; try { ${use}; } catch (error) { ${answer} = error.message; } `
            + wrong(`${answer} === null || ${answer} !== ${quoted(throws)}`);
    } else if (gives !== undefined && !types.task) {
        body = `const ${answer} = ${use}; ${wrong(differs(answer, gives, types.result))}`;
    }
    return `function check${index}(): boolean { ${locals.join(" ")} ${body} return true; }\nconst `;
}

// The findings of a program with the case and a constant for each of its calls.
export function evaluated(content, by = current) {
    const project = projectOf(content), [instance, module] = project.roots[0];
    const root = project.modules.find(row => row.instance === instance && row.module === module);
    const texts = [root.text, ...project.modules.filter(row => row !== root && row.text !== null).map(row => row.text)];
    const forwarded = new Set();
    const checks = content.calls.map((row, index) => {
        const types = declared(texts, row.call);
        if (!types.local) forwarded.add(row.call);
        return check(types, types.local ? row : { ...row, call: "forwarded_" + row.call }, index);
    });
    let text = root.text + "\n";
    if (forwarded.size > 0) {
        const names = [...forwarded].map(name => name + " as forwarded_" + name);
        text += `import { ${names.join(", ")} } from "./${basename(root.logical)}";\n`;
    }
    const sites = new Map();
    for (const [index, body] of checks.entries()) {
        text += body;
        sites.set(text.length, "checked" + index);
        text += `checked${index}: boolean = check${index}();\n`;
    }
    const extended = { ...root, text, bytes: Buffer.from(text), said: root.said === root.text ? text : root.said };
    const outcome = by.check({ ...project, modules: project.modules.map(row => row === root ? extended : row) });
    if (outcome.accepted === undefined && outcome.refused === undefined) throw new Error(JSON.stringify(outcome));
    return (outcome.refused ?? []).map(({ code, module: [owner, file], start, end }) => {
        const at = sites.get(start);
        if (owner === instance && file === module && at !== undefined && text.slice(start, end) === at) return { code, at };
        return { code, at: `${owner}/${file} ${start}-${end}` };
    });
}

export function evaluationProblems(content, by = current) {
    const expected = content.calls.flatMap(({ evaluation }, index) => evaluation === undefined ? [] : [evaluation + " at checked" + index]);
    const actual = evaluated(content, by).map(({ code, at }) => code + " at " + at);
    if (JSON.stringify(expected.sort()) === JSON.stringify(actual.sort())) return [];
    return [`expected ${JSON.stringify(expected)}, found ${JSON.stringify(actual)}`];
}
