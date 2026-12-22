import assert from "node:assert/strict";
import test from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, good, observe } from "../fixtures/consumer.ts";

test("the reader preserves exact UTF-16 slices across nested closers, shifts and contextual keywords", () => {
    const text = "// 🌕\r\n" + String.raw`import { Mutex } from "tsonic/resources";
@reference class Camera {}
class Box<T> {}
class Counter {
    n: int32;
    constructor() { this.n = -2_147_483_648; }
    inc(this: mut<Counter>): void { this.n += 1; }
}
function usingLock(box: Mutex<int32>, nested: Box<Box<Camera>>): boolean {
    using guard = box.lock();
    const v\u0061lue = guard.value >> 1;
    return value < 10;
}
` + good;
    const result = check(text);
    assert.equal(result.kind(), Accepted);
    const { unit } = observe(result.program());
    assert.equal(unit.text(), text);
    const nodes = unit.nodes();
    const slices = new Map<string, number>();
    for (let i = 0; i < nodes.count(); i += 1) {
        const node = unit.node(nodes.at(i)).value();
        const span = node.span();
        slices.set(text.slice(span.start(), span.end()), span.start());
    }
    for (const spelling of ["@reference", "2_147_483_648", "Box<Box<Camera>>", "this: mut<Counter>",
        "guard.value >> 1", "value < 10", "v\\u0061lue"]) {
        assert.equal(slices.get(spelling), text.indexOf(spelling), spelling);
    }
});

test("malformed tokens keep the original UTF-16 column after a CRLF and an astral character", () => {
    const prefix = "// line one\r\n/* 🚀 */ const input = ";
    for (const [token, code] of [["1__2", "SYN08"], ["'open", "SYN09"], ["'\\u12'", "SYN10"]] as const) {
        const result = check(prefix + token);
        assert.equal(result.kind(), Rejected, token);
        const first = result.diagnostics().at(0);
        assert.equal(first.code(), code);
        assert.equal(first.line(), 1);
        assert.equal(first.column(), prefix.length - prefix.indexOf("\n") - 1);
        assert.equal(first.span().start(), prefix.length);
        assert.equal(first.span().end(), prefix.length + token.length);
        assert.throws(() => result.program());
    }
});

test("unknown escapes have exact source ranges in values and module specifiers", () => {
    for (const [prefix, escape] of [
        ['const s = "first\\\r\n🚀', "\\z"],
        ['import { tick } from ".', "\\/"],
        ['function label(): string { return "prefix', "\\q"],
    ] as const) {
        const text = prefix + escape + 'tail";' + (prefix.startsWith("function") ? "}" : "") + good;
        const result = check(text);
        assert.equal(result.kind(), Rejected);
        const issue = result.diagnostics().at(0);
        assert.equal(issue.code(), "SYN11");
        assert.equal(issue.line(), prefix.includes("\n") ? 1 : 0);
        assert.equal(issue.column(), prefix.length - prefix.lastIndexOf("\n") - 1);
        assert.equal(issue.span().start(), prefix.length);
        assert.equal(issue.span().end(), prefix.length + escape.length);
        assert.throws(() => result.program());
    }
});

test("decorator identity and legal sites exclude runtime, repeated and legacy syntax", () => {
    for (const [text, code, site] of [
        ["function runtime(): void {} @runtime class A {}", "BIND05", "runtime class"],
        ["@reference @reference class A {}", "BIND01", "@reference class"],
        ["class A { @drop @drop close(this: mut<A>): void {} }", "BIND01", "@drop close"],
        ["function f(@reference x: int32): void {}", "SYN03", "@reference"],
        ["class Child extends Parent {}", "SYN03", "extends"],
        ["function f(): void { var name = 0; }", "SYN06", "var"],
        ["function f(): void { 1 as int32; }", "SYN03", "as int32"],
        ["namespace N {}", "SYN06", "namespace"],
    ] as const) {
        const result = check(text + good);
        assert.equal(result.kind(), Rejected, text);
        const issue = result.diagnostics().at(0);
        assert.equal(issue.code(), code, text);
        assert.equal(issue.span().start(), text.indexOf(site), text);
        assert.throws(() => result.program());
    }
});

test("explicit evaluation and immutable chains establish the same forbidden index and shift counts", () => {
    for (const [n, operation, code] of [[4, "data[count]", "INDEX01"], [32, "n << count", "NUM04"]] as const) {
        const prefix = 'import { FixedArray } from "tsonic/collections";' +
            `const limit: uint32 = ${n}; function number(): uint32 { return ${n}; }`;
        const suffix = "function f(data: FixedArray<int32, 4>, n: int32): int32 {";
        for (const amount of [String(n), "limit", "limit - 1 + 1", "comptime(number())"]) {
            const source = prefix + suffix + "const first: uint32 = " + amount +
                "; const count = first; return " + operation + "; }" + good;
            const result = check(source);
            assert.equal(result.kind(), Rejected, source);
            const issue = result.diagnostics().at(0);
            assert.equal(issue.code(), code, source);
            assert.ok(issue.span().start() >= source.indexOf(operation));
            assert.throws(() => result.program());
        }
    }
});

for (const [label, source, expected] of [
    ["side-effect import", 'import "./other.js";', "SYN06"],
    ["top-level execution", "main();", "SYN06"],
    ["mutable module cell", "let global = 1;", "SYN06"],
    ["runtime initialization", "function spin(): int32 { return 1 / 0; } const global = spin();", "CONST04"],
    ["ambient access", "function read(): void { console.log(1); }", "BIND04"],
    ["decorator builder", "@reference() class A {}", "SYN06"],
    ["marker", "@Reference class A {}", "BIND05"],
    ["unchecked member", "class A {} function f(x: A): int32 { return x.value; }", "FIELD04"],
] as const) {
    test("the source boundary rejects " + label, () => {
        const result = check(source + good);
        assert.equal(result.kind(), Rejected, source);
        const first = result.diagnostics().at(0);
        assert.equal(first.code(), expected, source.slice(first.span().start(), first.span().end()));
        assert.ok(first.span().start() < source.length);
        assert.throws(() => result.program());
    });
}

test("ordinary uppercase and lowercase names retain separate type and value identities", () => {
    const source = `
        class Camera {}
        class camera {}
        function Name(x: Camera): int32 { return 1; }
        function name(x: camera): int32 { return 2; }
        function run(): int32 { return Name(new Camera()) + name(new camera()); }
    `;
    const result = check(source + good);
    assert.equal(result.kind(), Accepted);
    const { use, item } = observe(result.program());
    assert.equal(use(item(0)).declaration().same(use(item(1)).declaration()), false);
    assert.equal(use(item(2)).declaration().same(use(item(3)).declaration()), false);
});
