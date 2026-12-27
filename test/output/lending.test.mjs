import assert from "node:assert/strict";
import test from "node:test";
import { emit } from "./source.mjs";

function caller(body) {
    const { project, diagnostic } = emit(`
class A implements ImplicitlyCopyable {
    readonly name: string;
    constructor(value: string) { this.name = value; }
}
class B implements ImplicitlyCopyable {
    readonly tag: int32;
    constructor(value: int32) { this.tag = value; }
}
class Row {
    readonly value: A | B;
    constructor(x: A | B) { this.value = x; }
}
${body}`);
    assert.equal(diagnostic, null);
    return project.files.find(f => f.path.endsWith("m0.rs")).text.split("pub fn f1(")[0];
}

test("read a union field directly and preserve an explicit copy", () => {
    for (const expression of ["x.value", "copy(x.value)"]) {
        const text = caller(`
function accept(a: A | B): boolean { return is<A>(a); }
export function run(x: Row): boolean { return accept(${expression}); }`);
        assert.match(text, /_Loan/);
        assert.equal(text.includes("Clone::clone"), expression.startsWith("copy"));
    }
});

test("read a narrowed arm in the second read parameter", () => {
    const text = caller(`
function equal(a: A, b: A): boolean { return a.name === b.name; }
export function run(a: A, x: A | B): boolean {
    if (is<A>(x)) return equal(a, x);
    return false;
}`);
    // Only the last argument is adjacent to the call. The first remains
    // an independently evaluated input.
    assert.match(text, /&raw const [^\n]*payload/);
    assert.doesNotMatch(text, /Clone::clone[^\n]*payload/);
});

test("lend a nested record field to a scalar reader", () => {
    const text = caller(`
type Part = { name: string };
type Container = { part: Part };
function length(a: Part): uint32 { return a.name.byteCount; }
export function run(x: Container): uint32 { return length(x.part); }`);
    assert.match(text, /field0/);
    assert.doesNotMatch(text, /Clone::clone/);
});

test("a returned value still owns its copy", () => {
    const text = caller("export function run(x: Row): A | B { return x.value; }");
    assert.match(text, /Clone::clone/);
});

test("an independent mutable argument leaves the reading input spare", () => {
    const text = caller(`
function mark(count: mut<int32>, value: A | B): boolean {
    count += 1;
    return is<A>(value);
}
export function run(x: Row): boolean {
    let n: int32 = 0;
    return mark(n, x.value);
}`);
    assert.doesNotMatch(text, /Clone::clone/);
});

test("one closed list type keeps distinct owned and borrowed representations", () => {
    const { project, diagnostic } = emit(`
function size(xs: int32[]): uint32 { return xs.count; }
function grow(xs: mut<int32[]>): void { xs.add(1); }
export function run(xs: owned<int32[]>): uint32 {
    const n = size(xs);
    grow(xs);
    return n + size(xs);
}`);
    assert.equal(diagnostic, null);
    const rust = project.files.map(f => f.text).join("\n");
    assert.match(rust, /: Vec<i32>/);
    assert.match(rust, /: &\s*Vec<i32>/);
    assert.match(rust, /: &mut Vec<i32>/);
});

test("fixed projections preserve addresses and the sole slice access uses get", () => {
    for (const type of ["int32[4]", "Slice<int32>", "int32[2][4]"]) {
        const item = type === "int32[2][4]" ? "a[0][1]" : "a[1]";
        const { project, diagnostic } = emit(
            `export function change(a: mut<${type}>): int32 { ${item} = 4; return ${item}; }`);
        assert.equal(diagnostic, null);
        const text = project.files.map(file => file.text).join("\n");
        assert.doesNotMatch(text, /\.as_(mut_)?ptr\(\)/);
        if (type === "Slice<int32>") {
            assert.match(text, /\.get_mut\(/);
            assert.match(text, /\.get\(/);
            assert.doesNotMatch(text, /slice::check|\.add\(/);
            continue;
        }
        for (const access of ["const", "mut"]) {
            assert.ok(text.includes("&raw " + access), text);
        }
        assert.match(text, /\.cast::<i32>\(\)\.add\(/);
    }
});

test("unboxed arm and optional writes keep the provenance of the owner", () => {
    const { project, diagnostic } = emit(`
class C { n: int32; constructor(n: int32) { this.n = n; } }
type A = { a: int32, v: C };
type B = { v: C, z: string };
export function change(x: mut<A | B>): int32 {
    const p: borrow<C> = x.v;
    if (is<A>(x)) x.a = 0;
    return p.n;
}
export function optional(x: mut<A | null>): void {
    if (x !== null) x.a = 1;
}`);
    assert.equal(diagnostic, null);
    const source = project.files.map(file => file.text).join("\n");
    assert.match(source, /place::project\(base, &payload\./);
    assert.match(source, /Some\(payload\) => tsonic_runtime::place::project\(base, payload\)\.cast_mut/);
    assert.match(source, /::Arm\d+\(payload\) => tsonic_runtime::place::project\(base, payload\)\.cast_mut/);
});

test("empty array views use aligned empty slices for both access modes", () => {
    const { project, diagnostic } = emit(`
export function size(data: int32[0]): uint32 { return data.slice(0).count; }
export function change(data: mut<int32[0]>): uint32 {
    let part: mut<Slice<int32>> = data.slice(0);
    return part.count;
}`);
    assert.equal(diagnostic, null);
    const code = project.files.map(row => row.text).join("\n");
    assert.match(code, /slice::empty\(_v\d+\)/);
    assert.match(code, /slice::empty_mut\(_v\d+\)/);
});

test("an immediate update stays on the parameter and an immediate call borrows the local", () => {
    const { project, diagnostic } = emit(`
function increment(n: mut<int32>): void { n += 1; }
export function run(): int32 { let n = 2; increment(n); return n; }`);
    assert.equal(diagnostic, null);
    const text = project.files.map(file => file.text).join("\n");
    assert.match(text, /#!\[deny\(unsafe_op_in_unsafe_fn\)\]/);
    assert.match(text, /::f\d+\(&mut _v\d+\)/);
    assert.doesNotMatch(text, /&raw mut|unsafe \{/);
});

test("a failing checked replacement precedes its effectful right side", () => {
    const { project, diagnostic } = emit(`
function rhs(n: mut<int32>): int32 { n += 1; return n; }
export function run(i: uint32): int32 {
    let n = 0;
    let a: int32[] = [0];
    try { a[i] = rhs(n); } catch { return n; }
    return a[0];
}`);
    assert.equal(diagnostic, null);
    const text = project.files.map(file => file.text).join("\n");
    const check = text.indexOf("slice::check(");
    const call = text.indexOf("::f", check);
    const store = text.indexOf(".as_mut_ptr().add(", call);
    assert.ok(check >= 0 && check < call && call < store, text);
});

test("an immediate interface argument borrows the object inside its box", () => {
    const { project, diagnostic } = emit(`
interface Source { next(): int32; }
class One implements Source { constructor() {} next(): int32 { return 1; } }
function read(s: Source): int32 { return s.next(); }
export function run(): int32 { const s: Source = new One(); return read(s); }`);
    assert.equal(diagnostic, null);
    const code = project.files.find(f => f.path === "tsonic_program/m0.rs").text;
    assert.match(code, /::f\d+\(&.*\*_v\d+/);
});

test("an indexed adapter discharges the retained receiver contract at its call", () => {
    const { project, diagnostic } = emit(`
function first(items: Indexed<string>): borrow<string, items> { return items.at(0); }
export function list(items: string[]): borrow<string, items> { return first(items); }`);
    assert.equal(diagnostic, null);
    const types = project.files.find(f => f.path === "tsonic_types.rs").text;
    assert.match(types, /fn call_1\(&self, a0: u32\).*unsafe \{ crate::m\d+::f\d+\(self, a0\) \}/);
    assert.doesNotMatch(types, /fn call_0\(&self\).*unsafe \{/);
});

test("a checked read of never keeps its nonreturning continuation", () => {
    const { project, diagnostic } = emit("export function read(xs: never[]): int32 { return xs[0]; }");
    assert.equal(diagnostic, null);
    const code = project.files.find(f => f.path === "tsonic_program/m0.rs").text;
    assert.match(code, /let Some\(element\d+\).*\.get\(.*fault::bounds[\s\S]*unreachable!\(\)/);
});

test("a raw address of the original pointer accesses no storage", () => {
    const { project, diagnostic } = emit("export function pass(x: mut<int32>): mut<int32> { return x; }");
    assert.equal(diagnostic, null);
    const code = project.files.find(f => f.path === "tsonic_program/m0.rs").text;
    assert.match(code, /(?:return|=) _v0;/);
    assert.doesNotMatch(code, /&raw mut \(\*_v\d+\)/);
});

test("text field claims agree with the spare copy decision", async () => {
    const { shared } = await import("../support/adapter.mjs");
    const { readCases } = await shared("read.mjs");
    const group = "ownership/transfers/spare-text:";
    const rows = await readCases([group + "unchanged-fields", group + "changed-by-a-later-argument"]);
    assert.equal(rows.length, 2);
    for (const { name, content } of rows) {
        const { project, diagnostic } = emit(content.source.join("\n"));
        assert.equal(diagnostic, null);
        const text = project.files.map(file => file.text).join("\n");
        const stable = name === group + "unchanged-fields";
        // The shared case has four readers, two for each storage form.
        assert.ok([...text.matchAll(/\.field0\b/g)].length >= (stable ? 4 : 1));
        const claims = [...text.matchAll(/Clone::clone\([^;\n]*\.field0\b/g)].length;
        assert.equal(claims, stable ? 0 : 1, name);
    }
});
