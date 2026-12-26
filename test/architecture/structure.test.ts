import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { checkFolders } from "./modules.ts";
import { portable, wgsl } from "./inventory.ts";
import * as rules from "./rules.ts";
import { frontend } from "./structure.ts";

const inspect = (file: string, source: string): string[] => rules.inspect(frontend, file, source);
const checkStructure = (files: ReadonlyMap<string, string>): void => rules.checkStructure(frontend, files);

test("front end layers own their data and depend only on earlier stages", () => {
    const files = new Map<string, string>();
    for (const path of portable) files.set(path, readFileSync("src/" + path, "utf8"));
    checkStructure(files);
    for (const path of wgsl) files.set(path, readFileSync("src/" + path, "utf8"));
    rules.checkStructure({ ...frontend, folders: [...frontend.folders, "wgsl"] }, files);
});

test("readers of a verified body choose reached operations or all positions explicitly", () => {
    const file = "program/targets/calls.ts";
    const plain = "for (let i = 0; i < rows.operations.count(); i += 1) read(i)";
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
    const example = 'import type { A } from "./a.js"; export * from "../b.js"; import("./c.js"); const text = `import "./d.js";`;';
    assert.deepEqual(rules.relativeImports("example.ts", example), ["./a.js", "../b.js", "./c.js"]);
});

test("the structure check includes type-only dependencies and re-exports", () => {
    assert.throws(() => inspect("syntax/a.ts", 'import type { T } from "../types/b.js";'), /imports/);
    assert.throws(() => checkStructure(new Map([
        ["base/a.ts", 'export { b } from "./b.js";'],
        ["base/b.ts", 'import type { a } from "./a.js";'],
    ])), /Import cycle/);
});

test("the limits count explicit inputs and the complete function", () => {
    inspect("base/a.ts", "class A { f(this:mut<A>,a,b,c,d,e){} }");
    assert.throws(() => inspect("base/a.ts", "function f(a,b,c,d,e,f){}"), /6 inputs/);
    assert.throws(() => inspect("base/a.ts", "function f() {" + "\n".repeat(60) + "}"), /61 lines/);
});

test("no source, test, script or file of cases has more than 600 lines", () => {
    checkFolders(["test", "scripts", "bootstrap", "command", "launcher", "spec/current/lld", "docs/handbook"]);
    const files = ["src", "test", "scripts", "bootstrap"].flatMap(folder =>
        readdirSync(folder, { recursive: true, encoding: "utf8" }).map(name => folder + "/" + name));
    const code = files.filter(file => /\.(?:ts|mts|mjs|js)$|^test\/cases\/corpus\/.*\.json$/.test(file));
    assert.ok(code.includes("src/index.ts") && code.includes("test/owners/client.d.mts") && code.includes("test/architecture/rules.ts")
        && code.includes("test/cases/corpus/results/circles.json"));
    for (const file of code) rules.checkLength(file, readFileSync(file, "utf8"));
    rules.checkLength("a.ts", "\n".repeat(600));
    assert.throws(() => rules.checkLength("a.ts", "\n".repeat(601)), /601 lines/);
});

test("reject raw discriminants while allowing a typed payload", () => {
    for (const source of [
        'type Operation = "Call" | "Read";',
        'class TokenKind { private code: uint32; }',
        'function read(kind:string) {}',
        'if (use.kind() === "Move") {}',
        'if (2 === input.tag) {}',
        'enum Action { Call }',
    ]) assert.throws(() => inspect("base/a.ts", source));
    inspect("base/a.ts", "type Term = Literal | Call; class Literal { value:uint32; }");
});

test("terminal labels are unique and belong to the terminal vocabulary", () => {
    const token = 'const plus = new Terminal("Plus");';
    inspect("syntax/tokens/terminals.ts", token);
    assert.throws(() => inspect("syntax/tokens/terminals.ts", token + 'const other = new Terminal("Plus");'), /Duplicate/);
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
    assert.equal(labels.size, 123);
});

test("standard spellings and their public domain labels are unique", () => {
    const first = 'const small = new NumericDomain("int8", "Int8");';
    const source = "names/declarations/standard.ts";
    inspect(source, first + 'const medium = new NumericDomain("int16", "Int16");');
    for (const second of ['"int8", "Int16"', '"int16", "Int8"']) {
        assert.throws(() => inspect(source, first + "const other = new NumericDomain(" + second + ");"), /Duplicate/);
    }
    const type = 'const array = new Library("Index", true, 1);';
    assert.throws(() => inspect(source, type + type), /Duplicate/);
    assert.throws(() => inspect("names/declarations/core.ts", type), /belongs to/);
    assert.throws(() => inspect("names/declarations/core.ts", 'import { Library } from "./standard.js";' + type), /belongs to/);
    inspect("names/declarations/core.ts", 'import { Library } from "../../source/project.js";' + type);
    inspect("names/declarations/core.ts", "class Library { constructor(readonly name: string) {} }" + type);
});

test("signature dependencies run from validation through collection to formation", () => {
    for (const [source, dependency] of [
        ["contracts/applications", "contracts/contracts"], ["contracts/contracts", "types/annotations"], ["contracts/completed", "types/annotations"],
        ["types/annotations", "types/ranges"], ["types/ranges", "types/named-types"], ["types/ranges", "types/requests"],
        ["types/named-types", "inputs/kinds"], ["types/requests", "types/publication"],
    ] as const) {
        const file = (name: string) => "signatures/" + name + ".ts";
        const reference = (name: string) => 'import type { Value } from "../' + name + '.js";';
        inspect(file(source), reference(dependency));
        assert.throws(() => inspect(file(dependency), reference(source)), /imports/);
    }
});
