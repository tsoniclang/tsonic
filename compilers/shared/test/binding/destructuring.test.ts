import assert from "node:assert/strict";
import { test } from "node:test";
import { bound } from "../fixtures/declarations.ts";

function findings(text: string) {
    const { reports, syntax } = bound(text);
    if (!reports.hasErrors()) {
        return [];
    }
    return reports.rejection(syntax).diagnostics.map(row => {
        const related = row.related[0];
        return [
            row.code,
            text.slice(row.site.start, row.site.end),
            row.site.start,
            related === undefined ? null : related.start,
        ];
    });
}

test("every name of a pattern is a name of its block", () => {
    for (const body of [
        "const { a, b: { c }, ...d } = p; a; c; d;",
        "const [a, , ...b] = p; a; b;",
        "for (const { key, value: v } of p) { key; v; }",
        "const f = ({ a, b }: P) => a + b; f(p);",
        "const f = ([a, b = a]: P) => { return b; };",
        "{ const { a } = p; a; } const a = 1;",
        "const { a = () => { const x = 1; return x; } } = p; const x = 2;",
        "const { a } = p; { const { a } = p; }",
    ]) {
        assert.deepEqual(findings("type P = int32; function run(p: P): void { " + body + " }"), [], body);
    }
});

test("the names of an input belong to the function", () => {
    assert.deepEqual(findings("function run({ a, b: c }: int32, d: int32): int32 { return a + c + d; }"), []);
    const repeated = "function run({ a }: int32, a: int32): void {}";
    assert.deepEqual(findings(repeated), [["BIND01", "a", repeated.lastIndexOf("a:"), repeated.indexOf("a }")]]);
    const local = "function run([a]: int32): void { const a = 1; }";
    assert.deepEqual(findings(local), [["BIND01", "a", local.indexOf("a = "), local.indexOf("a]")]]);
    const inside = "function run([a]: int32): void { { const a = 1; } }";
    assert.deepEqual(findings(inside), []);
});

test("a name and a field stand once", () => {
    for (const [text, first, second] of [
        ["type P = { a: int32, a: string };", 11, 21],
        ["function f(): void { const x = { a: 1, a: 2 }; }", 33, 39],
        ["function f(p: int32): void { const { a, b: a } = p; }", 37, 43],
        ["function f(p: int32): void { const [a, a] = p; }", 36, 39],
    ] as const) {
        assert.deepEqual(findings(text), [["BIND01", "a", second, first]], text);
    }
    const short = "function f(p: int32): void { const { a, a } = p; }";
    assert.deepEqual(findings(short), [["BIND01", "a", short.lastIndexOf("a }"), short.indexOf("a, a")]]);
    const twice = "function f(p: int32): void { const { a: b, a: c } = p; }";
    assert.deepEqual(findings(twice), [["BIND01", "a", twice.lastIndexOf("a:"), twice.indexOf("a:")]]);
});

test("a case names a type, and a body is a scope", () => {
    assert.deepEqual(
        findings(
            "class A {} function f(x: A): void { switch (x) { case is<A>: const a = 1; a; case null: const a = 2; a; } }",
        ),
        [],
    );
    assert.deepEqual(findings("class A<T> {} function f(x: A<int32>): void { switch (x) { case is<A<_>>: ; } }"), []);
    assert.deepEqual(
        findings("function f(x: int32): void { switch (x) { case is<B>: ; } }").map(row => row.slice(0, 2)),
        [["BIND02", "B"]],
    );
});

test("the names of a pattern of a module are names of the module", () => {
    for (const text of [
        "const p = 1; export const { a, b: { c }, ...d } = p; function run(): void { a; c; d; }",
        "const e = a; const [a, , ...b] = 1; const f = b;",
        "const { a, b = a } = 1; function run(a: int32): void { const b = 1; }",
        "const { a = () => { const x = 1; return x; } } = 1; const x = 2;",
        "export { b as c }; const { a: b } = 1;",
    ]) {
        assert.deepEqual(findings(text), [], text);
    }
    for (const [text, name, second, first] of [
        ["const { a, a } = 1;", "a", 11, 8],
        ["const { a, b: a } = 1;", "a", 14, 8],
        ["const a = 1; const [a] = 2;", "a", 20, 6],
        ["const [a] = 2; function a(): void {}", "a", 24, 7],
    ] as const) {
        assert.deepEqual(findings(text), [["BIND01", name, second, first]], text);
    }
    const { bindings, syntax } = bound("const { a: b } = 1; const c = a;");
    assert.equal(bindings.value(syntax.child(syntax.child(syntax.file(0).root(), 1), 1)) === null, true);
});

test("a default of a module sees the names before it, and everything else the constants", () => {
    const { bindings, syntax } = bound("const { a, b = a } = a;");
    const item = syntax.child(syntax.file(0).root(), 0);
    const second = syntax.child(syntax.child(item, 0), 1);
    const early = bindings.value(syntax.child(second, 2));
    const whole = bindings.value(syntax.child(item, 1));
    if (early === null || whole === null) {
        assert.fail("missing binding");
    }
    assert.equal(early.local()?.position, syntax.child(syntax.child(syntax.child(item, 0), 0), 1).position);
    assert.equal(whole.local(), null);
    assert.equal(whole.slot(), null);
});
