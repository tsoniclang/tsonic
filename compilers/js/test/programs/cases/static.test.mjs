import assert from "node:assert/strict";
import { test } from "node:test";
import { compile, text } from "../../support/project.mjs";

test("an applied array extent is a number with no runtime call", () => {
    const source = [
        'import { comptime } from "lang:comptime";',
        "function twice(n: uint32): uint32 { return n * 2; }",
        "function make<N extends comptime<uint32>>(): void { const width = twice(N); new int32[width](); }",
        "export function run(): void { make<4>(); }",
    ].join("\n");
    const output = compile({ "main.ts": source }, { names: ["run"] });
    const code = output.modules.map(name => text(output, name)).join("\n");
    assert.match(code, /new Array\(8\)/);
    assert.doesNotMatch(code, /twice/);
});

test("a class constant supplies the array extent with no runtime call", () => {
    const source = [
        'import { comptime } from "lang:comptime";',
        "function twice(n: uint32): uint32 { return n * 2; }",
        "class Ring<N extends comptime<uint32>> {",
        "    static readonly size = twice(N);",
        "    make(): int32[Ring.size] { return new int32[Ring.size](); }",
        "}",
        "export function run(): int32[8] { return new Ring<4>().make(); }",
    ];
    const output = compile({ "main.ts": source.join("\n") }, { names: ["run"] });
    const code = output.modules.map(name => text(output, name)).join("\n");
    assert.match(code, /new Array\(8\)/);
    assert.doesNotMatch(code, /twice|Ring\.size/);
});

test("two methods of one application read one array constant", () => {
    const source = [
        'import { comptime } from "lang:comptime";',
        "class Table<N extends comptime<uint32>> {",
        "    static readonly items: uint32[2] = [N, N + 1];",
        "    first(): uint32 { return Table.items[0]; }",
        "    last(): uint32 { return Table.items[1]; }",
        "}",
        "export function run(): uint32 { const r = new Table<4>(); return r.first() + r.last(); }",
    ];
    const output = compile({ "main.ts": source.join("\n") }, { names: ["run"] });
    const code = output.modules.map(name => text(output, name)).join("\n");
    assert.equal(code.match(/\[4, 5\]/g)?.length, 1);
});
