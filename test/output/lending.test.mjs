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

test("a mutable argument prevents lending the other input", () => {
    const text = caller(`
function mark(count: mut<int32>, value: A | B): boolean {
    count += 1;
    return is<A>(value);
}
export function run(x: Row): boolean {
    let n: int32 = 0;
    return mark(n, x.value);
}`);
    assert.match(text, /Clone::clone/);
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

test("fixed array and slice projections never borrow the whole owner", () => {
    for (const type of ["int32[4]", "Slice<int32>", "int32[2][4]"]) {
        const item = type === "int32[2][4]" ? "a[0][1]" : "a[1]";
        const { project, diagnostic } = emit(
            `export function change(a: mut<${type}>): int32 { ${item} = 4; return ${item}; }`);
        assert.equal(diagnostic, null);
        const text = project.files.map(file => file.text).join("\n");
        assert.doesNotMatch(text, /\.as_(mut_)?ptr\(\)/);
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
    assert.match(code, /slice::empty\(&raw const /);
    assert.match(code, /slice::empty_mut\(&raw mut /);
});
