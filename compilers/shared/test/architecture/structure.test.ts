import ts from "typescript";
import { constants, nodes, parse, vocabulary } from "./declarations.ts";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { checkFolders } from "./modules.ts";
import { portable } from "./inventory.ts";
import * as rules from "./rules.ts";
import { frontend } from "./structure.ts";

const inspect = (file: string, source: string): string[] => rules.inspect(frontend, file, source);
const checkStructure = (files: ReadonlyMap<string, string>): void => rules.checkStructure(frontend, files);

test("front end layers own their data and depend only on earlier stages", () => {
    const files = new Map<string, string>();
    for (const path of portable) {
        files.set(path, readFileSync("src/" + path, "utf8"));
    }
    checkStructure(files);
});

test("readers of a verified body choose reached operations or all positions explicitly", () => {
    const file = "program/targets/calls.ts";
    const plain = "for (let i = 0; i < rows.operations.count(); i += 1) read(i)";
    const raw = plain.replace("rows.operations.count()", "code.body.operationCount()");
    assert.throws(() => inspect(file, raw), /nextReached/);
    assert.throws(() => rules.inspect({ ...frontend, folders: ["emit"] }, "emit/body.ts", raw), /nextReached/);
    assert.throws(() => inspect(file, "const n = body.operationCount(); while (i < n) i++"), /nextReached/);
    assert.throws(() => inspect(file, "const n = body.operationCount; while (i < n()) i++"), /aliases operationCount/);
    inspect(file, "const allOperations = body.operationCount(); for (let i = 0; i < allOperations; i++) read(i)");
    inspect(file, "const marks = zeros(body.operationCount()); if (code.reached(id)) read(code.nextReached(0))");
    assert.throws(() => inspect(file, plain), /nextReached/);
    assert.throws(() => rules.inspect({ ...frontend, folders: ["emit"] }, "emit/body.ts", plain), /nextReached/);
    assert.throws(() => inspect(file, "const n = rows.operations.count(); while (i < n) i++"), /nextReached/);
    assert.throws(() => inspect(file, "const rows = code.body.rows.operations"), /aliases operations/);
    assert.throws(() => inspect(file, "read(code.facts.operations.at(id).reached)"), /Verified.reached/);
    assert.throws(() => inspect(file, "if (!facts.reached) return"), /Verified.reached/);
    inspect(file, "const allOperations = rows.operations.count(); for (let i = 0; i < allOperations; i++) read(i)");
    inspect(file, "const marks = zeros(rows.operations.count()); if (code.reached(id)) read(code.nextReached(0))");
    inspect("verify/checks/scan.ts", plain);
});

test("the import reader sees types, re-exports and literal imports outside test strings", () => {
    const example =
        'import type { A } from "./a.js"; export * from "../b.js"; import("./c.js"); const text = `import "./d.js";`;';
    assert.deepEqual(rules.relativeImports("example.ts", example), ["./a.js", "../b.js", "./c.js"]);
});

test("the structure check includes type-only dependencies and re-exports", () => {
    assert.throws(
        () =>
            checkStructure(
                new Map([
                    ["base/a.ts", 'export { b } from "./b.js";'],
                    ["base/b.ts", 'import type { a } from "./a.js";'],
                ]),
            ),
        /Import cycle/,
    );
});

test("each listed choice and vocabulary position has a class in its owner", () => {
    const owner = "base/owner.ts";
    const spec = { ...frontend, choices: new Map([["Kind", owner]]), positions: new Map([["Word", owner]]) };
    const declarations = "export class Kind {} export class Word {}";
    const check = (source: string): void =>
        rules.checkStructure(
            spec,
            new Map([
                [owner, source],
                ["base/other.ts", declarations],
            ]),
        );
    assert.throws(() => rules.checkStructure(spec, new Map()), /Missing class/);
    assert.throws(() => check("class Kind {}"), /Missing class/);
    assert.throws(() => check("class Word {} function f() { class Kind {} }"), /Missing class/);
    assert.throws(() => check('import { Kind } from "./other.js"; class Word {}'), /Missing class/);
    assert.throws(() => check(declarations + ' new Kind("a"); new Kind("a");'), /Duplicate Kind/);
    assert.throws(() => check(declarations + " new Word(1); new Word(1);"), /Duplicate vocabulary/);
    check(declarations + ' new Kind("a"); new Word(1);');
});

test("the limits count explicit inputs and the complete function", () => {
    inspect("base/a.ts", "class A { f(this:mut<A>,a,b,c,d,e){} }");
    assert.throws(() => inspect("base/a.ts", "function f(a,b,c,d,e,f){}"), /6 inputs/);
    inspect("base/a.ts", "function f() {" + "\n".repeat(119) + "}");
    assert.throws(() => inspect("base/a.ts", "function f() {" + "\n".repeat(120) + "}"), /121 lines/);
});

test("no source, test, script or file of cases has more than 1050 lines", () => {
    checkFolders([
        "test",
        "scripts",
        "bootstrap",
        "../../cli/command",
        "../../cli/launcher",
        "design/lld",
        "../../docs/handbook",
        "../../tests",
        "../../tools/release",
        "../../tools/build",
    ]);
    const files = [
        "src",
        "design/lld",
        "test",
        "scripts",
        "bootstrap",
        "../../cli/command/test",
        "../../cli/launcher/test",
        "../../tests",
        "../../tools/release",
        "../../tools/build",
    ].flatMap(folder => readdirSync(folder, { recursive: true, encoding: "utf8" }).map(name => folder + "/" + name));
    const code = files.filter(file => /\.(?:ts|mts|mjs|js)$|^test\/cases\/corpus\/.*\.json$/.test(file));
    assert.ok(
        code.includes("src/index.ts") &&
            code.includes("test/owners/client.d.mts") &&
            code.includes("test/architecture/rules.ts") &&
            code.includes("test/cases/corpus/results/circles.json"),
    );
    for (const file of code) {
        rules.checkLength(file, readFileSync(file, "utf8"));
    }
    rules.checkLength("a.ts", "\n".repeat(1050));
    assert.throws(() => rules.checkLength("a.ts", "\n".repeat(1051)), /1051 lines/);
});

test("reject raw discriminants while allowing a typed payload", () => {
    for (const source of [
        'type Operation = "Call" | "Read";',
        "class TokenKind { private code: uint32; }",
        "function read(kind:string) {}",
        'if (use.kind() === "Move") {}',
        "if (2 === input.tag) {}",
        "enum Action { Call }",
    ]) {
        assert.throws(() => inspect("base/a.ts", source));
    }
    inspect("base/a.ts", "type Term = Literal | Call; class Literal { value:uint32; }");
});

test("terminal labels are unique and belong to the terminal vocabulary", () => {
    const token = 'const plus = new Terminal("Plus");';
    inspect("syntax/tokens/terminals.ts", token);
    assert.throws(
        () => inspect("syntax/tokens/terminals.ts", token + 'const other = new Terminal("Plus");'),
        /Duplicate/,
    );
    assert.throws(() => inspect("syntax/tokens/scan.ts", token));
});

test("a new identity needs the row it indexes", () => {
    assert.throws(() => inspect("names/declarations/symbol.ts", "class SymbolDomain {}"), /row type/);
    assert.throws(() => inspect("base/identity/id.ts", "class TypeDomain {}"), /row type/);
});

test("each syntax choice has a unique reader label", () => {
    const labels = new Set<string>();
    for (const name of ["tokens/leaves", "tokens/declaration-roles", "tokens/operation-roles", "grammar/precedence"]) {
        const source = readFileSync("src/syntax/" + name + ".ts", "utf8");
        for (const [, label] of source.matchAll(/export const \w+ = new \w+\("(\w+)"\);/g)) {
            assert.ok(label && !labels.has(label), name + " repeats " + label);
            labels.add(label);
        }
    }
    assert.equal(labels.has("Using"), false);
    // Each entry is an Entry node. Only the list has a sequence label.
    assert.equal(labels.has("ConstructorEntries"), true);
    assert.equal(labels.has("ConstructorEntry"), false);
    assert.equal(labels.size, 120);
});

test("standard spellings and their public domain labels are unique", () => {
    const first = 'const small = new NumericSpelling("int8", "Int8");';
    const source = "names/declarations/standard.ts";
    inspect(source, first + 'const medium = new NumericSpelling("int16", "Int16");');
    for (const second of ['"int8", "Int16"', '"int16", "Int8"']) {
        assert.throws(() => inspect(source, first + "const other = new NumericSpelling(" + second + ");"), /Duplicate/);
    }
    const info = 'new LibraryInfo("Index", true, 1);';
    assert.throws(() => inspect(source, info + info), /Duplicate/);
    const type = "const array = new Library(15);";
    assert.throws(() => inspect(source, type + type), /Duplicate/);
    assert.throws(() => inspect("names/declarations/core.ts", type), /belongs to/);
    assert.throws(
        () => inspect("names/declarations/core.ts", 'import { Library } from "./standard.js";' + type),
        /belongs to/,
    );
    inspect("names/declarations/core.ts", 'import { Library } from "../../source/project.js";' + type);
    inspect("names/declarations/core.ts", "class Library { constructor(readonly name: string) {} }" + type);
});

test("type vocabulary positions follow the standard domains, libraries and builtins", () => {
    const standard = parse(readFileSync("src/names/declarations/standard.ts", "utf8"));
    const types = parse(readFileSync("src/types/domains/domains.ts", "utf8"));
    const rows = [];
    for (const declaration of [...constants(standard, true), ...constants(types, true)]) {
        let value = declaration.initializer;
        if (value && ts.isNewExpression(value) && value.expression.getText() === "Kind") {
            value = value.arguments?.[0];
        }
        if (!value || !ts.isNewExpression(value)) {
            continue;
        }
        const group = value.expression.getText();
        if (["NumericDomain", "Library", "Builtin"].includes(group)) {
            const position = value.arguments?.[0];
            assert.ok(position && ts.isNumericLiteral(position));
            rows.push({ name: declaration.name.getText(), group, position: Number(position.text) });
        }
    }
    const end = (name: string) => {
        const declaration = constants(standard, true).find(item => item.name.getText() === name);
        assert.ok(
            declaration?.type?.getText() === "uint32" &&
                declaration.initializer &&
                ts.isNumericLiteral(declaration.initializer),
        );
        return Number(declaration.initializer.text);
    };
    const numbers = end("numericTypes"),
        families = end("standardTypes");
    assert.ok(0 < numbers && numbers < families && families < rows.length && numbers <= 32);
    const builtin = types.statements.filter(ts.isClassDeclaration).find(item => item.name?.text === "Builtin");
    const constructor = builtin?.members.find(ts.isConstructorDeclaration);
    assert.ok(
        constructor &&
            nodes(constructor, ts.isBinaryExpression).some(assignment => {
                const sum = assignment.right;
                return (
                    ts.isPropertyAccessExpression(assignment.left) &&
                    assignment.left.expression.kind === ts.SyntaxKind.ThisKeyword &&
                    assignment.left.name.text === "position" &&
                    assignment.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
                    ts.isBinaryExpression(sum) &&
                    sum.operatorToken.kind === ts.SyntaxKind.PlusToken &&
                    sum.left.getText() === "standardTypes" &&
                    sum.right.getText() === "position"
                );
            }),
    );
    for (const [index, { name, group, position }] of rows.entries()) {
        assert.equal(position + (group === "Builtin" ? families : 0), index, name);
        assert.equal(group, index < numbers ? "NumericDomain" : index < families ? "Library" : "Builtin", name);
    }
    assert.deepEqual(
        rows.slice(-6).map(row => row.name),
        ["kindVariable", "kindApplication", "kindCondition", "kindBoundEntry", "kindRefined", "kindBaseProjection"],
    );
    const labels = vocabulary(types).filter(row => row.receiver === "kind" && !row.ctor);
    assert.deepEqual(
        labels.map(row => row.key),
        rows.slice(families).map(row => row.name),
    );
    assert.equal(new Set(labels.map(row => row.label)).size, labels.length);
    const descriptors = vocabulary(standard);
    for (const [group, ctor] of [
        ["NumericDomain", "NumericSpelling"],
        ["Library", "LibraryInfo"],
    ]) {
        assert.deepEqual(
            descriptors.filter(row => row.ctor === ctor).map(row => row.key),
            rows.filter(row => row.group === group).map(row => row.name),
        );
    }
    assert.throws(() => inspect("base/a.ts", "new NumericDomain(0)"), /belongs to/);
    assert.throws(() => inspect("types/domains/domains.ts", "new Builtin()"), /exactly one vocabulary position/);
    assert.throws(() => inspect("types/domains/domains.ts", "new Builtin(1, 2)"), /exactly one vocabulary position/);
    assert.throws(() => inspect("types/domains/domains.ts", "new Builtin(1); new Builtin(1)"), /Duplicate/);
});

test("signature dependencies run from validation through collection to formation", () => {
    for (const [source, dependency] of [
        ["contracts/actuals", "contracts/completed"],
        ["contracts/completed", "contracts/applications"],
        ["contracts/applications", "contracts/contracts"],
        ["contracts/contracts", "types/annotations"],
        ["contracts/completed", "types/annotations"],
        ["types/annotations", "types/ranges"],
        ["types/ranges", "types/named-types"],
        ["types/ranges", "types/requests"],
        ["types/named-types", "inputs/kinds"],
        ["types/requests", "types/publication"],
    ] as const) {
        const file = (name: string) => "signatures/" + name + ".ts";
        const reference = (name: string) => 'import type { Value } from "../' + name + '.js";';
        inspect(file(source), reference(dependency));
        assert.throws(() => inspect(file(dependency), reference(source)), /imports/);
    }
});
