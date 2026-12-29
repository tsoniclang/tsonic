import { owner } from "../../support/owners.mjs";
import assert from "node:assert/strict";
import { readCases } from "../read.mjs";
import { prepare, runSet } from "./run.mjs";
// For the generic functions of a source: programs that call one with chosen types, and the same programs with these types
// written into the body.
import ts from "typescript";

const failing = `
${owner}
import { started as beginItems } from "./boundary";
class HeldItems { items: Sequence<int32>[]; constructor(items: owned<Sequence<int32>[]>) { this.items = move(items); } }
function* failingItems(): Sequence<int32> { try { yield 1; } finally { throw new Error("released"); } }
`;
const integers = new Set([
    "int8",
    "int16",
    "int32",
    "int64",
    "uint8",
    "uint16",
    "uint32",
    "uint64",
    "nint",
    "nuint",
    "float16",
    "bfloat16",
    "float32",
    "float64",
]);
const scalars = new Set([...integers, "boolean", "string"]);
const capabilities = new Set(["Clone", "Copy", "Send", "Sync"]);
const wrappers = new Set(["owned", "mut", "borrow"]);

const parse = text => ts.createSourceFile("entry.ts", text, ts.ScriptTarget.Latest, true);
const typeOf = text => parse(`type X = ${text};`).statements[0].type;
const nameOf = node => (ts.isTypeReferenceNode(node) && ts.isIdentifier(node.typeName) ? node.typeName.text : null);

// An expression with a value of the type, or null. `aliases` has the type aliases and the classes of the source.
function value(node, aliases, seed, depth = 0) {
    if (depth > 6) {
        return null;
    }
    const inner = next => value(next, aliases, seed, depth + 1);
    if (ts.isParenthesizedTypeNode(node)) {
        return inner(node.type);
    }
    if (node.kind === ts.SyntaxKind.BooleanKeyword) {
        return seed % 2 === 0 ? "true" : "false";
    }
    if (node.kind === ts.SyntaxKind.StringKeyword) {
        return JSON.stringify("ab".repeat(seed + 1));
    }
    if (ts.isLiteralTypeNode(node)) {
        return node.getText();
    }
    if (ts.isArrayTypeNode(node)) {
        const items = [0, 1].map(next => value(node.elementType, aliases, seed + next, depth + 1));
        return items.includes(null) ? null : `[${items.join(", ")}]`;
    }
    if (ts.isTypeLiteralNode(node)) {
        const fields = node.members.map(member =>
            ts.isPropertySignature(member) && member.type ? [member.name.getText(), inner(member.type)] : [null, null],
        );
        return fields.some(([, given]) => given === null)
            ? null
            : `{ ${fields.map(row => row.join(": ")).join(", ")} }`;
    }
    if (ts.isUnionTypeNode(node)) {
        return inner(node.types[seed % node.types.length]);
    }
    const name = nameOf(node);
    if (name === null) {
        return null;
    }
    if (integers.has(name)) {
        return String(seed + 1);
    }
    if (name === "Sequence") {
        return "beginItems(failingItems())";
    }
    if (name === "Owner") {
        return "new Owner<HeldItems>(new HeldItems([beginItems(failingItems())]))";
    }
    const alias = aliases.get(name);
    if (alias === undefined || node.typeArguments) {
        return null;
    }
    return ts.isClassDeclaration(alias) ? created(alias, inner) : inner(alias);
}

function created(declaration, value) {
    const made = declaration.members.find(ts.isConstructorDeclaration);
    if (made === undefined) {
        return null;
    }
    const inputs = made.parameters.map(({ type }) =>
        type === undefined ? null : value(wrappers.has(nameOf(type)) ? type.typeArguments[0] : type),
    );
    return inputs.includes(null) ? null : `new ${declaration.name.text}(${inputs.join(", ")})`;
}

// The members of a shape, also of several that are joined, or null.
function fieldsOf(node, aliases) {
    if (ts.isTypeLiteralNode(node)) {
        return node.members.map(member => member.getText().replace(/[;,]$/, ""));
    }
    if (ts.isParenthesizedTypeNode(node)) {
        return fieldsOf(node.type, aliases);
    }
    const alias = nameOf(node) === null || node.typeArguments ? undefined : aliases.get(nameOf(node));
    return alias === undefined || ts.isClassDeclaration(alias) ? null : fieldsOf(alias, aliases);
}

// The numeric types of a bound, or null if it has something else.
function numbersOf(node, aliases) {
    if (ts.isParenthesizedTypeNode(node)) {
        return numbersOf(node.type, aliases);
    }
    if (ts.isUnionTypeNode(node)) {
        const members = node.types.map(member => numbersOf(member, aliases));
        return members.includes(null) ? null : members.flat();
    }
    const name = nameOf(node);
    if (integers.has(name)) {
        return [name];
    }
    const alias = aliases.get(name);
    return alias === undefined || node.typeArguments || ts.isClassDeclaration(alias) ? null : numbersOf(alias, aliases);
}

// Whether each class that the text of a type names can be copied as the bound asks.
function copied(type, bound, aliases) {
    const asked = /\b(Copy|Clone)\b/.exec(bound)?.[1];
    if (asked === undefined) {
        return true;
    }
    return [...aliases]
        .filter(([name, row]) => ts.isClassDeclaration(row) && new RegExp(`\\b${name}\\b`).test(type))
        .every(([, row]) =>
            (row.heritageClauses ?? []).some(clause =>
                clause.types.some(({ expression }) => [asked, "Copy"].includes(expression.getText())),
            ),
        );
}

// Types with what the bound asks for: each of its numeric types, a list, records with more fields, or the classes of the source that name all of its
// interfaces. None if the bound depends on another type parameter or if the source has no such class.
function fitting(bound, names, aliases) {
    if (names.some(name => new RegExp(`\\b${name}\\b`).test(bound.getText()))) {
        return [];
    }
    const parts = (ts.isIntersectionTypeNode(bound) ? [...bound.types] : [bound]).filter(
        part => !capabilities.has(nameOf(part)),
    );
    const numbers = parts.length === 1 ? numbersOf(parts[0], aliases) : null;
    if (numbers !== null) {
        return numbers;
    }
    const fields = parts.map(part => fieldsOf(part, aliases));
    if (!fields.includes(null)) {
        const all = fields.flat().join(", "),
            copied = /\b(Copy|Clone)\b/.test(bound.getText());
        return [`{ ${all} }`, `{ ${all}, other: int32 }`, ...(copied ? [] : [`{ ${all}, tasks: Owner<HeldItems> }`])];
    }
    const wanted = parts.map(part => part.getText().replace(/\s/g, ""));
    return [...aliases.values()]
        .filter(row => ts.isClassDeclaration(row) && !row.typeParameters)
        .filter(row => {
            const named = (row.heritageClauses ?? []).flatMap(clause =>
                clause.types.map(type => type.getText().replace(/\s/g, "")),
            );
            return wanted.every(part => named.includes(part));
        })
        .map(row => row.name.text);
}

// The text of a node with each name of `types` replaced.
function written(node, types) {
    const source = node.getSourceFile(),
        changes = [];
    const visit = next => {
        const name = nameOf(next);
        if (name !== null && types.has(name)) {
            changes.push([next.getStart(), next.end, types.get(name)]);
        } else if (ts.isIdentifier(next) && types.has(next.text) && !ts.isPropertyAccessExpression(next.parent)) {
            changes.push([next.getStart(), next.end, types.get(next.text)]);
        } else {
            ts.forEachChild(next, visit);
        }
    };
    visit(node);
    let text = "",
        from = node.getStart();
    for (const [start, end, to] of changes) {
        text += source.text.slice(from, start) + to;
        from = end;
    }
    return text + source.text.slice(from, node.end);
}

// The shapes that the body asks for, so that some answers are known and some are not.
function asked(body, names) {
    const shapes = new Set();
    const visit = node => {
        if (ts.isCallExpression(node) && ["has", "is"].includes(node.expression.getText())) {
            for (const type of node.typeArguments ?? []) {
                if (!names.some(name => new RegExp(`\\b${name}\\b`).test(type.getText()))) {
                    shapes.add(type.getText());
                }
            }
        }
        ts.forEachChild(node, visit);
    };
    visit(body);
    return [...shapes].slice(0, 3);
}

const domain = parameter => /^comptime<(\w+)>$/.exec(parameter.constraint?.getText())?.[1];

// In new T[N]() the empty argument list fixes the only possible count.
function emptyCounts(body) {
    const names = new Set();
    function visit(node) {
        if (ts.isNewExpression(node) && node.arguments?.length === 0 && ts.isElementAccessExpression(node.expression)) {
            const count = node.expression.argumentExpression;
            if (ts.isIdentifier(count)) {
                names.add(count.text);
            }
        }
        ts.forEachChild(node, visit);
    }
    visit(body);
    return names;
}

// Lists of types for the type parameters, or none if nothing is known that has what a bound asks for.
function choices(declaration, aliases) {
    const names = declaration.typeParameters.map(row => row.name.text),
        nodes = declaration.typeParameters.map(row => row.constraint);
    const bounds = nodes.map(node => node?.getText() ?? ""),
        fixed = declaration.typeParameters.map(domain);
    const free = bounds.map(
        bound => bound === "" || bound.split("&").every(row => row.trim() === "" || capabilities.has(row.trim())),
    );
    const own = nodes.map((node, i) => (free[i] || fixed[i] ? null : fitting(node, names, aliases)));
    if (own.some(row => row?.length === 0) || fixed.some(kind => kind && (!scalars.has(kind) || kind === "string"))) {
        return [];
    }
    const throwing = bound => (bound === "" ? "Sequence<int32>" : null);
    const shapes = asked(declaration.body, names),
        plain = ["int32", ...shapes, ...shapes.map(shape => `${shape} | { other: int32 }`)];
    const empty = emptyCounts(declaration.body);
    const constant = (i, seed) =>
        fixed[i] === "boolean" ? String(seed % 2 === 0) : empty.has(names[i]) ? "0" : String(seed + 1);
    const row = (type, seed) =>
        bounds.map((_, i) => (fixed[i] ? constant(i, seed) : own[i] ? own[i][seed % own[i].length] : type));
    const most = Math.max(plain.length, ...own.map(types => types?.length ?? 0)),
        lists = [];
    for (let seed = 0; seed < most; seed += 1) {
        lists.push(row(plain[seed % plain.length], seed));
    }
    for (const type of plain) {
        for (let at = 0; at < names.length; at += 1) {
            if (!free[at] || throwing(bounds[at]) === null) {
                continue;
            }
            lists.push(row(type, 1).map((kept, i) => (i === at ? throwing(bounds[i]) : kept)));
        }
    }
    const fit = lists.filter(list => list.every((type, i) => fixed[i] || copied(type, bounds[i], aliases)));
    return [...new Map(fit.map(list => [list.join(), list])).values()];
}

// The function that calls, or null if an input has no simple value.
function caller(declaration, types, aliases, callee) {
    const lines = [],
        inputs = [];
    for (const [i, parameter] of declaration.parameters.entries()) {
        if (parameter.initializer || parameter.questionToken || parameter.dotDotDotToken || !parameter.type) {
            return null;
        }
        let type = typeOf(written(parameter.type, types)),
            wrapper = nameOf(type);
        if (wrappers.has(wrapper)) {
            type = type.typeArguments[0];
        } else {
            wrapper = null;
        }
        // A mutable optional place can start empty, including for a callee
        // that never returns when the place has already been filled.
        while (ts.isParenthesizedTypeNode(type)) {
            type = type.type;
        }
        const empty =
            wrapper === "mut" &&
            ts.isUnionTypeNode(type) &&
            type.types.some(arm => ts.isLiteralTypeNode(arm) && arm.literal.kind === ts.SyntaxKind.NullKeyword);
        const given = empty ? "null" : value(type, aliases, i);
        if (given === null) {
            return null;
        }
        lines.push(`let given${i}: ${type.getText()} = ${given};`);
        inputs.push(wrapper === "owned" ? `move(given${i})` : `given${i}`);
    }
    const result = declaration.type === undefined ? null : typeOf(written(declaration.type, types)),
        name = result === null ? null : nameOf(result);
    if (result === null) {
        return null;
    }
    const call = `${callee}(${inputs.join(", ")})`,
        text = result.getText();
    if (name === "Sequence") {
        return `export function run(): int32 { ${lines.join(" ")} let n: int32 = 0; for (const item of ${call}) n += 1; return n; }`;
    }
    if (name === "Task") {
        const inside = result.typeArguments[0].getText();
        return scalars.has(inside)
            ? `export async function run(): Task<${inside}> { ${lines.join(" ")} return await ${call}; }`
            : inside === "void"
              ? `export async function run(): Task<int32> { ${lines.join(" ")} await ${call}; return 1; }`
              : null;
    }
    if (scalars.has(text)) {
        return `export function run(): ${text} { ${lines.join(" ")} return ${call}; }`;
    }
    if (text === "void") {
        return `export function run(): int32 { ${lines.join(" ")} ${call}; return 1; }`;
    }
    return `export function run(): int32 { ${lines.join(" ")} const result = ${call}; return 1; }`;
}

// For each choice `{ name, generic, written }`: two texts that export the function `run`.
export function* pairs(text) {
    if (/\brun\b/.test(text)) {
        text = text.replace(/\brun\b/g, "runs");
    }
    const source = parse(text),
        aliases = new Map();
    for (const row of source.statements) {
        if (ts.isTypeAliasDeclaration(row) && !row.typeParameters) {
            aliases.set(row.name.text, row.type);
        }
        if (ts.isClassDeclaration(row) && row.name) {
            aliases.set(row.name.text, row);
        }
    }
    for (const row of source.statements) {
        if (!ts.isFunctionDeclaration(row) || !row.typeParameters || !row.body || !row.name) {
            continue;
        }
        for (const list of choices(row, aliases)) {
            const constants = [];
            const argumentsOf = row.typeParameters.map((parameter, i) => {
                const kind = domain(parameter);
                if (!kind) {
                    return list[i];
                }
                const local = "chosen" + i;
                constants.push(`const ${local}: ${kind} = ${list[i]};`);
                return local;
            });
            const types = new Map(
                row.typeParameters.map((parameter, i) => [
                    parameter.name.text,
                    /[|&]/.test(list[i]) ? `(${list[i]})` : argumentsOf[i],
                ]),
            );
            const name = row.name.text,
                copy = `${name}Written`;
            const [first, second] = [
                caller(row, types, aliases, `${name}<${argumentsOf.join(", ")}>`),
                caller(row, types, aliases, copy),
            ];
            if (first === null) {
                continue;
            }
            const kind = `${row.modifiers?.some(next => next.kind === ts.SyntaxKind.AsyncKeyword) ? "async " : ""}function${row.asteriskToken ? "*" : ""}`;
            const inputs = row.parameters.map(parameter => written(parameter, types)).join(", ");
            const body = `${kind} ${copy}(${inputs}): ${written(row.type, types)} ${written(row.body, types)}`;
            const source = [text, failing, ...constants].join("\n");
            yield {
                name: `${name}<${list.join(", ")}>`,
                generic: `${source}\n${first}`,
                written: `${source}\n${body}\n${second}`,
            };
        }
    }
}

// It runs until somebody stops it.
const endless = "generics/instances/templates:generic-function-that-loops";
// Another function of the same name takes the call.
const otherwise = new Set([
    "functions/overloads/slot-overloads:typed-named-constants-choose-their-1",
    "functions/overloads/slot-overloads:ordinary-string-overload-selected-independently-1",
    "functions/overloads/slot-overloads:ordinary-string-overload-selected-independently-2",
]);

// A sibling that was refused must have diagnostics. A missing program or a limit is not a refusal.
function* comparisons(compiler, samples, families, counts) {
    const seen = new Set();
    for (const { name, content } of samples) {
        const text = Array.isArray(content.source) ? content.source.join("\n") : content.source;
        if (
            content.accepted === undefined ||
            content.limits !== undefined ||
            typeof text !== "string" ||
            name === endless
        ) {
            continue;
        }
        for (const pair of pairs(text)) {
            if (seen.has(pair.generic)) {
                continue;
            }
            seen.add(pair.generic);
            const select = source => prepare(compiler, source, content.turn, true);
            const written = select(pair.written);
            if (!written.program) {
                assert.ok(written.outcome.refused?.length, name + " " + JSON.stringify(written.outcome));
                counts.unavailable++;
                continue;
            }
            const generic = select(pair.generic);
            if (!generic.program) {
                assert.ok(
                    otherwise.has(name) && generic.outcome.refused?.length,
                    name + " " + pair.name + " " + JSON.stringify(generic.outcome),
                );
                counts.unavailable++;
                continue;
            }
            const key = `${families.length} / ${name} / ${pair.name}`;
            families.push(key);
            yield { name: key + " generic", checked: generic };
            yield { name: key + " written", checked: written };
        }
    }
}

export async function writtenComparisons(compiler, options) {
    const families = [],
        extra = { unavailable: 0, equal: 0, thrown: 0 };
    const { counts, answers } = await runSet(
        compiler,
        comparisons(compiler, await readCases(), families, extra),
        options,
    );
    if (options?.prepareOnly) {
        assert.ok(families.length > 375, families.length + " pairs");
        assert.equal(counts.programs, families.length * 2);
        return counts;
    }
    for (const key of families) {
        const [first] = answers.get(key + " generic"),
            [second] = answers.get(key + " written");
        assert.deepEqual(first, second, key);
        if ("throws" in first) {
            extra.thrown++;
        } else {
            extra.equal++;
        }
    }
    assert.ok(extra.equal > 300 && extra.thrown > 75, JSON.stringify(extra));
    return { ...counts, ...extra };
}
