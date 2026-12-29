import assert from "node:assert/strict";
import { test } from "node:test";
import { parsed } from "../fixtures/declarations.ts";

type Refusal = readonly [source: string, code: string, at: string];

function accepts(sources: readonly string[], wrap: (source: string) => string) {
    for (const source of sources) {
        const { syntax, reports } = parsed(wrap(source));
        const found = reports.hasErrors() ? reports.rejection(syntax).diagnostics.map(row => row.code) : [];
        assert.deepEqual(found, [], source);
        assert.equal(syntax.count(), reports.nodeCount(), source);
    }
}

function refuses(sources: readonly Refusal[], wrap: (source: string) => string) {
    for (const [source, code, at] of sources) {
        const text = wrap(source) + " function after(): void {}";
        const { syntax, reports } = parsed(text);
        const [first, ...others] = reports.rejection(syntax).diagnostics;
        assert.ok(first, source);
        assert.deepEqual([first.code, text.slice(first.site.start, first.site.end)], [code, at], source);
        assert.equal(others.length, 0, source);
        // The next declaration is read, so the braces are counted.
        assert.equal(syntax.definitionCount() > 0, true, source);
    }
}

const inBody = (source: string) => `function run(): void { ${source} }`;
const asType = (source: string) => `function run(x: ${source}): void {}`;
const alone = (source: string) => source;

test("record types stand wherever a type can", () => {
    accepts(
        [
            "{ name: string }",
            "{ name: string, age: int32, }",
            "{ name: string; age: int32; }",
            "{ a: { b: int32 } }",
            "{ a: int32 }[]",
            "{ a: int32 }[3]",
            "{ a: int32 } | null",
            "({ a: int32 })",
            "Box<{ a: int32 }>",
            "{ class: int32, type: string }",
            "(p: { a: int32, b: int32 }) => void",
            "borrow<{ a: int32 }>",
        ],
        asType,
    );
    accepts(
        [
            "type P = { a: int32 };",
            "function f<T extends { name: string }>(x: T): void {}",
            "function f<T extends { name: string } & Copyable>(x: T): void {}",
            "class C { p: { a: int32 }; }",
        ],
        alone,
    );
    refuses(
        [
            ["{}", "SYN03", "}"],
            ["{ a?: int32 }", "SYN03", "?"],
            ["{ readonly a: int32 }", "SYN03", "a"],
            ['{ "a": int32 }', "SYN03", '"a"'],
            ["{ a(): int32 }", "SYN03", "("],
            ["{ [k: string]: int32 }", "SYN03", "["],
            ["{ a: int32 b: int32 }", "SYN03", "b"],
        ],
        asType,
    );
});

test("a brace is a record where a value is expected and a block at the start of a statement", () => {
    accepts(
        [
            'const p = { a: 1, b: "x" };',
            "const p = { a, b, };",
            "const p = { a: { b: 1 }, c };",
            "f({ a: 1 }, { b: 2 });",
            "const p = [{ a: 1 }, { a: 2 }];",
            "return { a: 1 };",
            "const p = b ? { a: 1 } : { a: 2 };",
            "const n = { a: 1 }.a;",
            "const p = { f: () => { return 1; }, g: 2 };",
            "const p = { class: 1 };",
            "{ a; }",
            "const f = () => ({ a: 1 });",
            "const p = { a: b ? 1 : 2, c: x ?? y };",
            "const p = { ...x };",
            "const p = { ...x, a, ...f(y), };",
            "const t = `${{ a: 1 }.a}`;",
        ],
        inBody,
    );
    refuses(
        [
            ["const p = {};", "SYN03", "}"],
            ["const p = { ... };", "SYN03", "}"],
            ['const p = { "a": 1 };', "SYN03", '"a"'],
            ["const p = { a() {} };", "SYN03", "("],
            ["const p = { class };", "SYN05", "class"],
            ["const p = { a: 1 b: 2 };", "SYN03", "b"],
            ["const p = { a: };", "SYN03", "}"],
        ],
        inBody,
    );
});

test("a declaration, a loop and an input take parts", () => {
    accepts(
        [
            "const { a } = p;",
            "const { a, b: c, d = 1, e: f = 2, } = p;",
            "const { a: { b }, c: [d, , e] } = p;",
            "const [a, , b] = p;",
            "const [a, ...rest] = p;",
            "const { a, ...rest } = p;",
            "let [a = () => { const x = 1; }, b] = p;",
            "const { a }: P = p;",
            "for (const { key, value } of m) {}",
            "for (const [a, b] of m) { a; }",
            "for (let [a, b] = p; a < b; a += 1) {}",
            "const f = ({ a, b }: P) => a;",
            "const f = ([a, b]: P, c: int32): int32 => { return a; };",
            "g(({ a }) => a);",
            "g(([a = 1]) => a);",
            "const f = async ({ a }: P) => a;",
        ],
        inBody,
    );
    accepts(
        [
            "function f({ a, b }: P, [c]: Q): void {}",
            "class C { m({ a }: P): void {} constructor([a]: P) {} }",
            "function f({ a = () => { return 1; } }: P): void {}",
        ],
        alone,
    );
    refuses(
        [
            ["const {} = p;", "SYN03", "}"],
            ["const [] = p;", "SYN03", "]"],
            ["const { a.b } = p;", "SYN03", "."],
            ["const [...a, b] = p;", "SYN03", ","],
            ["const { ...{ a } } = p;", "SYN03", "{"],
            ['const { "a": b } = p;', "SYN03", '"a"'],
            ["const { [a]: b } = p;", "SYN03", "["],
            ["const { a };", "SYN03", ";"],
            ["try {} catch ({ a }) {}", "SYN03", "{"],
        ],
        inBody,
    );
    accepts(["const { a, b: [c = 1] } = p;", "export const [a, , ...b] = p", "export const { a }: P = p;"], alone);
    refuses(
        [
            ["function f({ a }): void {}", "SYN03", ")"],
            ["const { a };", "SYN03", ";"],
            ["const { a }: P;", "SYN03", ";"],
        ],
        alone,
    );
});

test("an assignment to parts is told from a list and from a group", () => {
    accepts(
        [
            "[a, b] = [b, a];",
            "({ a, b } = p);",
            "({ a: b.c, d: e[0] = 1 } = p);",
            "[a[0], b.c] = p;",
            "[a, ...b] = p;",
            "({ a: [b, c] } = p);",
            "[a, , b] = p;",
            "for (; b; [a, b] = [b, a]) {}",
            "[a, b].length;",
            "[a][0] = 1;",
            "({ a: 1 }).a;",
            "(a).b = 1;",
        ],
        inBody,
    );
    refuses(
        [
            ["({ a } = p;", "SYN03", ";"],
            ["{ a } = p;", "SYN06", "="],
            ["const x = [a] = p;", "SYN03", "="],
            ["return\n{ a: 1 };", "SYN12", "{"],
        ],
        inBody,
    );
});

test("a switch has cases, bodies without braces, and default at the end", () => {
    accepts(
        [
            "switch (x) {}",
            "switch (x) { case is<A>: case is<B>: return 1; case null: f(); g(); default: return 2; }",
            "switch (x) { case has<{ a: int32 }>: ; case null: { f(); } }",
            "switch (x.y) { default: f(); }",
            "switch ({ a: 1 }.a) { case null: f({ a: 1 }); }",
            'switch (x) { case 1: f(); case -1: case "a": case limit: g(); }',
        ],
        inBody,
    );
    refuses(
        [
            ["switch;", "SYN03", ";"],
            ["switch (x) { case: f(); }", "SYN03", ":"],
            ["switch (x) { case is<A>: }", "SYN03", "}"],
            ["switch (x) { default: f(); case null: g(); }", "SYN03", "case"],
            ["switch (x) { f(); }", "SYN03", "f"],
            ["switch (x) { case is: f(); }", "SYN03", ":"],
            ["switch (x) { case null f(); }", "SYN03", "f"],
        ],
        inBody,
    );
});

test("a function can leave its result to its body", () => {
    accepts(
        [
            "function f() { return 1; }",
            "async function f(a: int32) {}",
            "class C { m() {} static n() { return 1; } }",
            "interface I { m(); }",
        ],
        alone,
    );
});
