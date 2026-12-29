import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "../build.mjs";

let api;
before(async () => {
    api = await compileClient("test/program/entry/conversions.tsonic.ts", { roots: ["src/index.ts"] });
});

function compile(text) {
    const project = api.createProject(false);
    api.limitSource(project, 10, 100000, 10000, 100);
    api.limitAnalysis(project, 128, 1000000, 1000);
    api.limitEvaluation(project, 10000, 64, 500000);
    api.addModule(project, "app", "entry.ts", Buffer.from(text));
    api.addRoot(project, "app", "entry.ts");
    const result = api.checkSource(project);
    assert.deepEqual(
        [...result.diagnostics].map(row => [row.code, row.site.start]),
        [],
    );
    assert.ok(result.assembly.program, result.limit?.dimension ?? result.issue);
    return result.assembly.program;
}

test("an owned conversion includes only incoming alternatives", () => {
    assert.deepEqual(api.conversions(compile("export function f(x: string): string | null { return x; }")), [
        "string -> string | null [string] string present own",
    ]);
    assert.deepEqual(api.conversions(compile("export function f(): string | null { return null; }")), [
        "null -> string | null [null] - nullable own",
    ]);
    assert.deepEqual(api.conversions(compile('export function f(): string | int32 { return "s"; }')), [
        "string -> int32 | string [string] string present own",
    ]);
    assert.deepEqual(
        api.conversions(compile("export function f(x: string | null): string | int32 | null { return x; }")),
        ["string | null -> int32 | string | null [null,string] string nullable own"],
    );
});

test("a narrowing before another conversion excludes the removed arm at both steps", () => {
    const program = compile(`
export function f(x: string | int32 | null): string | int32 | boolean | null {
    if (x === null) return 1;
    return x;
}`);
    assert.deepEqual(api.conversions(program), [
        "int32 -> boolean | int32 | string | null [int32] int32 present own",
        "int32 | string | null -> int32 | string [int32,string] - present own",
        "int32 | string -> boolean | int32 | string | null [int32,string] - present own",
    ]);
});

test("a loan keeps its read access and backing through widening", () => {
    const program = compile("class A {} class B {} export function f(x: A): borrow<A | B, x> { return x; }");
    assert.deepEqual(api.conversions(program), ["A -> A | B [A] A present read"]);
});

test("closing a generic union merges duplicate alternatives before publication", () => {
    const program = compile(`
import type { Copy } from "lang:capabilities";
function lift<T extends Copy>(x: T): T | string | null { return x; }
export function f(x: string): string | null { return lift<string>(x); }`);
    assert.deepEqual(api.conversions(program), ["string -> string | null [string] string present own"]);
});

test("the closed check refuses a changed answer even when the operation is unchanged", () => {
    const program = compile("export function f(x: string | null): string | int32 | null { return x; }");
    assert.equal(api.acceptsConversion(program, "valid"), true);
    for (const change of [
        "missing",
        "absent",
        "payload",
        "access",
        "from",
        "to",
        "omitted",
        "extra",
        "swapped",
        "duplicate",
        "range",
    ]) {
        assert.equal(api.acceptsConversion(program, change), false, change);
    }
});
