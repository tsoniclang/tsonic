import { basename, dirname, join } from "node:path/posix";
import ts from "typescript";
import { current } from "./current.mjs";
import { projectOf } from "./read.mjs";

const quoted = value => JSON.stringify(value);
const float = type => /^(?:b?float16|float32|float64)/.test(type);

// The value as an expression of this type, or null if a case has no text for it.
function literal(value, type) {
    if (value === null) {
        return "null";
    }
    if (typeof value === "string") {
        return quoted(value);
    }
    if (typeof value === "boolean") {
        return String(value);
    }
    if (Array.isArray(value)) {
        const items = value.map(item => literal(item, type.replace(/\[\w*\]$/, "")));
        return items.includes(null) ? null : "[" + items.join(", ") + "]";
    }
    const text = typeof value === "number" ? String(value) : (value.integer ?? value.float);
    if (text === undefined) {
        return null;
    }
    const whole = float(type) && !/[.eIN]/.test(text) ? text + ".0" : text;
    const special = { NaN: "0.0 / 0.0", Infinity: "1.0 / 0.0", "-Infinity": "-1.0 / 0.0" }[text];
    return special === undefined
        ? whole
        : `${type.match(/^(?:b?float16|float32|float64)/)?.[0] ?? "float64"}(${special})`;
}

// Whether the place does not have the value.
function differs(place, value, type) {
    if (Array.isArray(value)) {
        const item = type.replace(/\[\w*\]$/, "");
        return [
            `${place}.slice(0).len() !== ${value.length}`,
            ...value.map((part, i) => differs(`${place}[${i}]`, part, item)),
        ].join(" || ");
    }
    const missing = value !== null && /\bnull\b/.test(type) ? place + " === null || " : "";
    if (value?.float === "NaN") {
        return `${missing}${place} === ${place}`;
    }
    const zero = value?.float === "-0" ? ` || 1.0 / ${place} > 0.0` : "";
    const arms = type
        .split("|")
        .map(arm => arm.trim())
        .filter(arm => arm !== "null");
    if (arms.length > 1 && value !== null) {
        const arm = arms.includes(typeof value) ? typeof value : arms.find(name => /^(u?int|b?float)/.test(name));
        return `!is<${arm}>(${place}) || ${place} !== ${literal(value, arm)}`;
    }
    return `${missing}${place} !== ${literal(value, type)}${zero}`;
}

// Read the declaration behind the public spelling for the check added to an accepted project.
// The call itself still goes through the root export.
function sourceOf(project, from, specifier) {
    if (specifier.startsWith("./") || specifier.startsWith("../")) {
        const path = join(dirname(from.logical), specifier).replace(/\.(js|ts)$/, "") + ".ts";
        return project.modules.find(row => !row.form && row.instance === from.instance && row.logical === path);
    }
    const map = project.maps.find(([owner, name]) => owner === from.instance && name === specifier);
    return map && project.modules.find(row => !row.form && row.instance === map[2][0] && row.module === map[2][1]);
}

function declaration(project, root, name, files) {
    const todo = [{ row: root, name }],
        seen = new Map();
    for (const { row, name: requested } of todo) {
        if (!row?.text || seen.get(row)?.has(requested)) {
            continue;
        }
        if (!seen.has(row)) {
            seen.set(row, new Set());
        }
        seen.get(row).add(requested);
        if (!files.has(row)) {
            files.set(row, ts.createSourceFile("case.ts", row.text, ts.ScriptTarget.Latest));
        }
        const file = files.get(row);
        const follow = (specifier, original) => todo.push({ row: sourceOf(project, row, specifier), name: original });
        let local = requested,
            listed = false;
        for (const entry of file.statements) {
            if (!ts.isExportDeclaration(entry) || entry.isTypeOnly) {
                continue;
            }
            const list = entry.exportClause;
            if (!list) {
                follow(entry.moduleSpecifier.text, requested);
            }
            if (!list || !ts.isNamedExports(list)) {
                continue;
            }
            const item = list.elements.find(part => !part.isTypeOnly && part.name.text === requested);
            if (!item) {
                continue;
            }
            const original = (item.propertyName ?? item.name).text;
            if (entry.moduleSpecifier) {
                follow(entry.moduleSpecifier.text, original);
            } else {
                local = original;
                listed = true;
            }
        }
        let imported = false;
        for (const item of file.statements) {
            if (
                ts.isFunctionDeclaration(item) &&
                item.name?.text === local &&
                item.body &&
                (listed || item.modifiers?.some(mod => mod.kind === ts.SyntaxKind.ExportKeyword))
            ) {
                return { file, found: item, local: row === root && local === name };
            }
            if (!listed || !ts.isImportDeclaration(item) || item.importClause?.isTypeOnly) {
                continue;
            }
            const imports = item.importClause?.namedBindings;
            if (!imports || !ts.isNamedImports(imports)) {
                continue;
            }
            const input = imports.elements.find(part => !part.isTypeOnly && part.name.text === local);
            if (input) {
                imported = true;
                follow(item.moduleSpecifier.text, (input.propertyName ?? input.name).text);
            }
        }
        if (listed && !imported) {
            for (const { instance, specifier } of project.ambients) {
                if (instance === row.instance) {
                    follow(specifier, local);
                }
            }
        }
    }
    throw new Error("no function " + name);
}

function declared(project, root, name, files) {
    const { file, found, local } = declaration(project, root, name, files);
    const written = node => (node === undefined ? "" : node.getText(file));
    const result = written(found.type),
        alias = file.statements.find(row => ts.isTypeAliasDeclaration(row) && row.name.text === result);
    const inputs = found.parameters.map(({ type }) => {
        const mutable = type !== undefined && ts.isTypeReferenceNode(type) && written(type.typeName) === "mut";
        return { mutable, type: written(mutable ? type.typeArguments[0] : type) };
    });
    const type = alias?.type ?? found.type;
    const task = type && ts.isTypeReferenceNode(type) && written(type.typeName) === "Task";
    return { inputs, local, result: written(type), task };
}

// A function that calls the case and compares, and a constant that asks for it.
function check(types, { call, with: given = [], gives, throws }, index, error) {
    const locals = [];
    const inputs = given.map((value, i) => {
        const { type = "", mutable } = types.inputs[i] ?? {};
        const input = literal(value, type);
        if (!mutable) {
            return input;
        }
        locals.push(`let input${i}: ${type} = ${input};`);
        return "input" + i;
    });
    const use = `${call}(${inputs.join(", ")})`;
    const answer = "answer" + index,
        wrong = condition => `if (${condition}) throw new ${error}("wrong");`;
    // A task cannot be evaluated, and comparing the task with its eventual result is ill-typed.
    let body = use + ";";
    if (throws !== undefined) {
        body =
            `let ${answer}: string | null = null; try { ${use}; } catch (error) { ${answer} = error.message; } ` +
            wrong(`${answer} === null || ${answer} !== ${quoted(throws)}`);
    } else if (gives !== undefined && !types.task) {
        body = `const ${answer} = ${use}; ${wrong(differs(answer, gives, types.result))}`;
    }
    return `function check${index}(): boolean { ${locals.join(" ")} ${body} return true; }\nconst `;
}

// The findings of a program with the case and a constant for each of its calls.
export function evaluated(content, by = current) {
    const project = projectOf(content),
        [instance, module] = project.roots[0];
    const root = project.modules.find(row => row.instance === instance && row.module === module);
    const forwarded = new Set(),
        files = new Map();
    let error = "CheckError";
    while (root.text.includes(error)) {
        error += "_";
    }
    const checks = content.calls.map((row, index) => {
        const types = declared(project, root, row.call, files);
        if (!types.local) {
            forwarded.add(row.call);
        }
        return check(types, types.local ? row : { ...row, call: "forwarded_" + row.call }, index, error);
    });
    let text = root.text + "\n";
    if (checks.some(body => body.includes(`new ${error}(`))) {
        text += `import { Error as ${error} } from "lang:basics";\n`;
    }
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
    const extended = { ...root, text, bytes: Buffer.from(text) };
    const outcome = by.check({ ...project, modules: project.modules.map(row => (row === root ? extended : row)) });
    if (outcome.accepted === undefined && outcome.refused === undefined) {
        throw new Error(JSON.stringify(outcome));
    }
    return (outcome.refused ?? []).map(({ code, module: [owner, file], start, end }) => {
        const at = sites.get(start);
        if (owner === instance && file === module && at !== undefined && text.slice(start, end) === at) {
            return { code, at };
        }
        return { code, at: `${owner}/${file} ${start}-${end}` };
    });
}

export function evaluationProblems(content, by = current) {
    const expected = content.calls.flatMap(({ evaluation }, index) =>
        evaluation === undefined ? [] : [evaluation + " at checked" + index],
    );
    const actual = evaluated(content, by).map(({ code, at }) => code + " at " + at);
    if (JSON.stringify(expected.sort()) === JSON.stringify(actual.sort())) {
        return [];
    }
    return [`expected ${JSON.stringify(expected)}, found ${JSON.stringify(actual)}`];
}
