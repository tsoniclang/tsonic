import { emitUniform } from "../support/boundary/frame.mjs";
import { collect } from "../programs/applications/packages.mjs";
import { emitText } from "./source.mjs";
import assert from "node:assert/strict";
import test from "node:test";
import * as api from "@tsonic/rust";
import { sourceProject } from "../support/adapter.mjs";
import { emit, checkClient } from "./source.mjs";

function caller(body, imports = []) {
    const { project, diagnostic } = emit(
        `import { Copy } from "lang:capabilities";

class A implements Copy {
    readonly name: string;
    constructor(value: string) { this.name = value; }
}
class B implements Copy {
    readonly tag: int32;
    constructor(value: int32) { this.tag = value; }
}
class Row {
    readonly value: A | B;
    constructor(x: A | B) { this.value = x; }
}
${body}`,
        false,
        false,
        imports,
    );
    assert.equal(diagnostic, null);
    return project.files
        .find(f => f.path.endsWith("m0.rs"))
        .text.split(/\n(?=pub fn )/)
        .find(part => part.startsWith("pub fn run("));
}

test("read a union field directly and preserve an explicit copy", () => {
    for (const expression of ["x.value", "x.value.clone()"]) {
        const text = caller(`
function accept(a: A | B): boolean { return is<A>(a); }
export function run(x: Row): boolean { return accept(${expression}); }`);
        assert.match(text, /_Loan/);
        assert.equal(text.includes("Clone::clone"), expression.endsWith(".clone()"));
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
    assert.match(text, /::equal\(a, [^\n]*payload/);
    assert.doesNotMatch(text, /Clone::clone[^\n]*payload/);
});

test("lend a nested record field to a scalar reader", () => {
    const text = caller(
        `
type Part = { name: string };
type Container = { part: Part };
function length(a: Part): uint32 { return a.name.byteCount(); }
export function run(x: Container): uint32 { return length(x.part); }`,
        ["common:text"],
    );
    assert.match(text, /\.part\b/);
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
function size(xs: int32[]): uint32 { return xs.len(); }
function grow(xs: mut<int32[]>): void { xs.push(1); }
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

test("fixed projections and slices use the original indexed place and check each dynamic bound once", () => {
    for (const type of ["int32[4]", "Slice<int32>", "int32[2][4]"]) {
        const item = type === "int32[2][4]" ? "a[0][1]" : "a[1]";
        const { project, diagnostic } = emit(
            `export function change(a: mut<${type}>): int32 { ${item} = 4; return ${item}; }`,
        );
        assert.equal(diagnostic, null);
        const text = project.files.map(file => file.text).join("\n");
        assert.doesNotMatch(text, /\.as_(mut_)?ptr\(\)/);
        if (type === "Slice<int32>") {
            assert.deepEqual(text.match(/slice::check|\[1u32 as usize\]/g), [
                "slice::check",
                "[1u32 as usize]",
                "slice::check",
                "[1u32 as usize]",
            ]);
            assert.doesNotMatch(text, /\.get(_mut)?\(/);
            checkClient(
                project,
                `let mut xs = [0, 1, 0];
        assert_eq!(library::change(&mut xs)?, 4);
        assert_eq!(library::change(&mut xs[..1]).unwrap_err().place(), "main.ts:1:55");
        assert_eq!(xs, [0, 4, 0]);`,
            );
            continue;
        }
        assert.doesNotMatch(text, /&raw|\.add\(|get_unchecked|unsafe \{/);
        const nested = type === "int32[2][4]";
        const access = nested ? "[0u32 as usize][1u32 as usize]" : "[1u32 as usize]";
        assert.equal(text.split(access).length, 3, text);
        checkClient(
            project,
            `let mut xs = ${nested ? "[[0; 4]; 2]" : "[0; 4]"};
            assert_eq!(library::change(&mut xs), 4);
            assert_eq!(xs${nested ? "[0][1]" : "[1]"}, 4);`,
        );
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
    // One pattern reaches the field, so the loan of v and the write of a are disjoint for rustc.
    assert.match(source, /::Record_[0-9a-f]{8} \{ v: ref payload, \.\. \}\) => payload/);
    assert.match(source, /::Record_[0-9a-f]{8} \{ a: ref mut payload, \.\. \}\) => payload, _ => unreachable!\(\)/);
    assert.match(source, /Some\([^\n]*\{ a: ref mut payload, \.\. \}\) => payload/);
    assert.doesNotMatch(source, /Clone::clone\(/);
    checkClient(project, "");
});

test("empty array views use aligned empty slices for both access modes", () => {
    const { project, diagnostic } = emitText(`
export function size(data: int32[0]): uint32 { return data.slice(0).len(); }
export function change(data: mut<int32[0]>): uint32 {
    let part: mut<Slice<int32>> = data.slice(0);
    return part.len();
}`);
    assert.equal(diagnostic, null);
    const code = project.files.map(row => row.text).join("\n");
    assert.match(code, /slice::from\(data, 0u32,/);
    assert.match(code, /slice::from_mut\(&mut \*data, /);
});

test("an immediate update stays on the parameter and an immediate call borrows the local", () => {
    const { project, diagnostic } = emit(`
function increment(n: mut<int32>): void { n += 1; }
export function run(): int32 { let n = 2; increment(n); return n; }`);
    assert.equal(diagnostic, null);
    const text = project.files.map(file => file.text).join("\n");
    assert.match(text, /#!\[deny\(unsafe_op_in_unsafe_fn\)\]/);
    assert.match(text, /::increment\(&mut n\)/);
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
    const call = text.indexOf("::rhs(", check);
    const store = text.indexOf(" as usize] = ", call);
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
    assert.match(code, /::read\(&\*s\)/);
});

test("an indexed adapter discharges the retained receiver contract at its call", () => {
    const { project, diagnostic } = emit(`
interface Input {
    count(): uint32;
    at(index: uint32): borrow<string, this>;
}
class Rows implements Input {
    readonly xs: string[];
    constructor(xs: owned<string[]>) { this.xs = move(xs); }
    count(): uint32 { return this.xs.len(); }
    at(index: uint32): borrow<string, this> { return this.xs[index]; }
}
function first(items: Input): borrow<string, items> { return items.at(0); }
export function list(items: Rows): borrow<string, items> { return first(items); }`);
    assert.equal(diagnostic, null);
    const types = project.files.find(f => f.path === "tsonic_types.rs").text;
    assert.match(
        types,
        /fn call_1<'a>\(&'a self, a0: u32\) -> Result<&'a [^{]*\{ crate::tsonic_types::Rows::at\(self, a0\) \}/,
    );
    assert.doesNotMatch(types, /unsafe \{/);
});

test("a checked read of never keeps its nonreturning continuation", () => {
    const { project, diagnostic } = emit("export function read(xs: never[]): int32 { return xs[0]; }");
    assert.equal(diagnostic, null);
    const code = project.files.find(f => f.path === "tsonic_program/m0.rs").text;
    assert.match(code, /slice::check\([^;]*\)\?;\s*match xs\[0u32 as usize\] \{\}/);
    checkClient(project, `assert_eq!(library::read(&vec![]).unwrap_err().place(), "main.ts:1:51");`);
});

test("a raw address of the original pointer accesses no storage", () => {
    const { project, diagnostic } = emit("export function pass(x: mut<int32>): mut<int32> { return x; }");
    assert.equal(diagnostic, null);
    const code = project.files.find(f => f.path === "tsonic_program/m0.rs").text;
    assert.match(code, /return (?:x|&mut \*x);/);
});

test("text field claims agree with the spare copy decision", () => {
    for (const stable of [true, false]) {
        const { project, diagnostic } = emitText(`
function size(text: string, at: uint32): uint32 { return text.byteCount() + at; }
class Kept {
    source: string;
    constructor(s: string) { this.source = s; }
    change(this: mut<Kept>): uint32 { this.source = "new"; return 1; }
    read(): uint32 { return size(this.source, 0); }
    update(this: mut<Kept>): uint32 { return size(this.source, ${stable ? "1" : "this.change()"}); }
}
class View {
    readonly source: borrow<string, s>;
    constructor(s: string) { this.source = s; }
    read(): uint32 { return size(this.source, 0); }
    update(this: mut<View>): uint32 { return size(this.source, 1); }
}
export function run(s: string): uint32 {
    let kept = new Kept(s);
    let view = new View(s);
    return kept.read() + kept.update() + view.read() + view.update();
}`);
        assert.equal(diagnostic, null);
        const text = project.files.map(file => file.text).join("\n");
        assert.ok([...text.matchAll(/\.source\b/g)].length >= 4);
        const claims = [...text.matchAll(/Clone::clone\([^;\n]*\.source\b/g)].length;
        assert.equal(claims, stable ? 0 : 1, text);
    }
});

function nativeReader(result, body) {
    const source = sourceProject(false, null, ["common:text"]);
    const declaration = `export declare function unit(text: string, offset: uint32): ${result};`;
    const entry = `import { unit } from "./units";
${body}`;
    api.addModule(source, "project", "main.ts", Buffer.from(entry));
    api.mapModule(source, "project", "./units", "native", "units");
    api.addRoot(source, "project", "main.ts");
    const options = api.createOptions();
    collect(source, options);
    api.describeModule(source, "native", "units", "units", declaration);
    api.declareItem(source, "native#unit", "unit", "unit", declaration);
    api.stateFact(source, "native#unit", "whole", 0, "fails", "no");
    api.stateFact(source, "native#unit", "whole", 0, "reenters", "no");
    api.stateRequires(source, "native#unit", "whole", 0, "nothing", null);
    api.stateThread(source, "native#unit", "any", 0);
    api.stateFact(source, "native#unit", "input", 0, "escapes", result.startsWith("borrow") ? "result" : "no");
    const checked = api.checkSource(source);
    assert.ok(checked.assembly, JSON.stringify(checked.issue ?? checked.limit ?? checked.diagnostics));
    api.selectEntry(options, 0);
    const missing = emitUniform(checked.assembly, options);
    assert.equal(missing.project, null);
    assert.equal(missing.diagnostic.code, "RUST_LINK");
    assert.deepEqual(missing.diagnostic.site, {
        instance: "project",
        source: "main.ts",
        start: entry.indexOf("unit("),
    });
    api.linkFunction(options, "native#unit", "crate::unit");
    for (let i = 0; i < 3; i++) {
        api.linkValue(options, "direct");
    }
    api.linkNeeds(options, "none", null, null, "safe");
    const { project, diagnostic } = emitUniform(checked.assembly, options);
    assert.equal(diagnostic, null);
    return project.files.map(file => file.text).join("\n");
}

test("a native reader uses the verified field through a second argument call", () => {
    for (const [expression, result] of [
        ["this.source, this.at", "uint32"],
        ["this.source.clone(), this.at", "uint32"],
        ["this.source, this.index()", "uint32"],
        ["this.source, this.at", "string"],
        ["this.source, this.at", "borrow<string, text>"],
    ]) {
        const text = nativeReader(
            result,
            `class Reader {
    source: string;
    at: uint32;
    constructor(s: string) { this.source = s; this.at = 0; }
    index(): uint32 { return this.at; }
    read(): uint32 { return unit(${expression})${result === "uint32" ? "" : ".byteCount()"}; }
}
export function run(s: string): uint32 { const o = new Reader(s); return o.read(); }`,
        );
        // For an escaping result the verifier already borrowed the field.
        // Do not turn that loan into one of an intermediate owned copy.
        if (result.startsWith("borrow")) {
            assert.match(text, /-> \*const tsonic_runtime::Text/);
        }
        const direct = !expression.includes(".clone()");
        assert.equal(/(?: = &\(\*self\)\.source;|external_\d+\(&\(\*self\)\.source,)/.test(text), direct, expression);
        assert.equal(/Clone::clone\(.*\.source\)/.test(text), !direct, expression);
    }
});

test("eight reading calls use owned and borrowed fields without a claim", () => {
    const rows = ["function local(text: string, at: uint32): uint32 { return text.byteCount() + at; }"];
    const calls = [];
    for (const [type, field] of [
        ["Kept", "string"],
        ["View", "borrow<string, s>"],
    ]) {
        rows.push(`class ${type} {
            readonly source: ${field};
            at: uint32;
            constructor(s: string) { this.source = s; this.at = 0; }`);
        for (const reader of ["unit", "local"]) {
            for (const mutable of [false, true]) {
                const name = reader + (mutable ? "Change" : "Read");
                const receiver = mutable ? `this: mut<${type}>` : "";
                rows.push(`${name}(${receiver}): uint32 { return ${reader}(this.source, this.at); }`);
                calls.push(`v${type}.${name}()`);
            }
        }
        rows.push("}");
    }
    rows.push("export function run(s: string): uint32 { let vKept = new Kept(s); let vView = new View(s);");
    rows.push("return " + calls.join(" + ") + "; }");
    const text = nativeReader("uint32", rows.join("\n"));
    assert.ok([...text.matchAll(/\.source\b/g)].length >= 8);
    assert.doesNotMatch(text, /Clone::clone\([^;\n]*\.source\b/);
});

test("a local text lends through widening only for an implicit stable copy", () => {
    for (const [argument, kept] of [
        ["x", false],
        ["x.clone()", true],
    ]) {
        const { project, diagnostic } = emitText(`
function measure(text: string | null): uint32 { return text === null ? 0 : text.byteCount(); }
export function run(): uint32 { let x = "foo"; return measure(${argument}); }`);
        assert.equal(diagnostic, null);
        const text = project.files.find(file => file.path.endsWith("m0.rs")).text;
        assert.equal(/Clone::clone/.test(text), kept, text);
        assert.match(text, /::measure\(Some\(&/);
    }
});

test("a reading input widens the text address without claiming its owner", () => {
    const { project, diagnostic } = emitText(`
type Field = { text: string };
function measure(text: string | null): uint32 { return text === null ? 0 : text.byteCount(); }
export function run(field: Field): uint32 { return measure(field.text); }`);
    assert.equal(diagnostic, null);
    const text = project.files.map(file => file.text).join("\n");
    assert.match(text, /\.text\b/);
    assert.doesNotMatch(text, /Clone::clone\([^;\n]*\.text\b/);
});

test("both self appends must snapshot both inputs and use the ordinary join", () => {
    for (const update of ["result += result", "result = result + result"]) {
        const { project, diagnostic } = emit(`
export function twice(s: string): string { let result = s; ${update}; return result; }`);
        assert.equal(diagnostic, null);
        const text = project.files.map(file => file.text).join("\n");
        const join = text.match(/let ts0_parts = \((_v\d+),core::clone::Clone::clone\(&result\),\);/);
        assert.ok(join, text);
        assert.match(text.slice(0, join.index), new RegExp(join[1] + " = [^;]*Clone::clone\\(&result\\)"));
        assert.doesNotMatch(text, /words::extend|mem::swap/);
    }
});

test("computed vectors keep their call order and pass the three results by reference", () => {
    const { project, diagnostic } = emit(`
class Vector {
    n: int32;
    constructor(n: int32) { this.n = n; }
    combine(b: Vector, c: Vector): int32 { return this.n + b.n + c.n; }
}
function load(n: int32): Vector { return new Vector(n); }
export function run(): int32 { return load(1).combine(load(2), load(3)); }`);
    assert.equal(diagnostic, null);
    const text = project.files.find(file => file.path.endsWith("m0.rs")).text;
    const loaded = [...text.matchAll(/(_v\d+) = crate::main::load\((\d+)i32\)/g)];
    assert.deepEqual(
        loaded.map(match => match[2]),
        ["1", "2", "3"],
    );
    assert.ok(text.includes("::combine(" + loaded.map(match => "&" + match[1]).join(", ") + ")"), text);
});

test("a narrowed absence widens to a reading input with a different payload", async () => {
    const { shared } = await import("../support/adapter.mjs");
    const { readCases } = await shared("read.mjs");
    const [row] = await readCases(["loans/choices/null-loans:lend-the-absent-member-of-another-optional"]);
    const { project, diagnostic } = emit(row.content.source);
    assert.equal(diagnostic, null);
    assert.match(project.files.map(file => file.text).join("\n"), / = None;/);
});

test("two shared input fields reach a synchronous reader as references", () => {
    const { project, diagnostic } = emit(`
type Pair = { first: string; second: string };
function same(a: string, b: string): boolean { return a === b; }
export function run(p: Pair): boolean { return same(p.first, p.second); }`);
    assert.equal(diagnostic, null);
    const text = project.files.find(file => file.path.endsWith("m0.rs")).text;
    assert.match(text, /\.first/);
    assert.match(text, /\.second/);
    assert.doesNotMatch(text, /unsafe \{ &\(\*_v/);
});

test("disjoint mutable operands do not need temporary raw pointers", () => {
    const { project, diagnostic } = emit(`
type Pair = { a: int32; b: int32 };
function add(a: mut<int32>, b: mut<int32>): void { a = a + b; }
export function run(p: mut<Pair>): void { add(p.a, p.b); }`);
    assert.equal(diagnostic, null);
    const text = project.files.find(file => file.path.endsWith("m0.rs")).text;
    assert.match(text, /::add\(&mut p\.a, (?:&mut p\.b|_v\d+)\)/);
    assert.doesNotMatch(text, /&raw mut/);
});

test("an empty constructor returns a literal without uninitialized storage", () => {
    const { project, diagnostic } = emit(`
class Empty { constructor() {} }
export function run(): Empty { return new Empty(); }`);
    assert.equal(diagnostic, null);
    const text = project.files.find(file => file.path.endsWith("m0.rs")).text;
    assert.match(text, /return crate::tsonic_types::Empty;/);
    assert.match(project.files.map(file => file.text).join("\n"), /pub struct Empty;/);
    assert.doesNotMatch(text, /Space::|\.read\(\)/);
});

test("a shared reference widens through the safe optional conversion", () => {
    const { project, diagnostic } = emit(`
class Row { n: int32; constructor() { this.n = 1; } }
function read(x: Row | null): int32 { return x === null ? 0 : x.n; }
export function run(x: Row): int32 { return read(x); }`);
    assert.equal(diagnostic, null);
    const code = project.files.find(file => file.path.endsWith("m0.rs")).text;
    assert.match(code, /::read\(Some\(x\)\)/);
    assert.doesNotMatch(code, /new_unchecked|NonNull/);
});

test("placement nests the last arithmetic operand without delaying a checked error", () => {
    const { project, diagnostic } = emit(`
        export function read(n: int32, x: int32): int32 {
            const first = 42 / x;
            return first + (n * 3);
        }
    `);
    assert.equal(diagnostic, null);
    const body = project.files.find(row => row.path.endsWith("m0.rs")).text;
    assert.match(body, / \+ [^;]* \* /);
    assert.match(body, /= tsonic_runtime::number::i32::divide[^;]*\)\?;/);
    assert.ok(body.indexOf("div") < body.indexOf(" + "));
});

test("a write consumes the old owner before the install, once per assignment", () => {
    const { project, diagnostic } = emit(`import { drop } from "lang:classes";

        class TicketOwner {
            n: int32;
            constructor(n: int32) { this.n = n; }
            @drop close(this: mut<this>): void { this.n = 0; }
        }
        export function read(n: int32): int32 {
            let first = new TicketOwner(n);
            first = new TicketOwner(n + 1);
            return first.n;
        }
    `);
    assert.equal(diagnostic, null);
    const body = project.files.find(row => row.path.endsWith("m0.rs")).text;
    assert.match(body, /\{ let _released = first; \};\s+first = _v\d+;/);
});

test("the checked request creates one iterator and retains each round's index", () => {
    const { project, diagnostic } = emit(`
        export function sum(xs: int32[]): int32 {
            let total: int32 = 0;
            for (const item of xs) {
                if (item === 0) continue;
                total += item;
            }
            return total;
        }
    `);
    assert.equal(diagnostic, null);
    const body = project.files.find(row => row.path.endsWith("m0.rs")).text;
    assert.equal(body.match(/\.enumerate\(\)/g)?.length, 1);
    assert.match(
        body,
        /let mut ts0_iter(\d+) = [^;]+;[\s\S]*?loop \{[\s\S]*?let Some\(\(ts0_at, _v\d+\)\) = ts0_iter\1\.next\(\) else \{/,
    );
    assert.match(body, /let Some\(\(ts0_at, (_v\d+)\)\)[\s\S]*?= ts0_at as u32;[\s\S]*?= \*\1;/);
    assert.doesNotMatch(body, /\.as_ptr\(\)\.add\(/);
});

test("a producer restores its owner only when the request delivers an item", () => {
    const { project, diagnostic } = emit(`import { Sequence } from "lang:sequences";

        function* rows(): Sequence<int32> { yield 7; yield 9; }
        async function ready(n: int32): Task<int32> { return n; }
        export async function run(): Task<int32> { return await consume(rows()); }
        async function consume(stream: owned<Sequence<int32>>): Task<int32> {
            let total: int32 = 0;
            for (const item of move(stream)) { total += await ready(item); if (total > 0) break; }
            return total;
        }
    `);
    assert.equal(diagnostic, null);
    const body = project.files.find(row => row.path.endsWith("m0.rs")).text;
    assert.match(body, /items\.start\(\)\.await/);
    assert.equal(body.match(/items\.give\(/g)?.length, 2);
    assert.match(
        body,
        /match (_v\d+)\.take\(\)\.unwrap\(\)\.next\(\) \{[\s\S]*?Advance::Item\(rest, ts0_item\) => \{\s*\1 = Some\(rest\);/,
    );
    assert.match(body, /Advance::Exhausted =>/);
    checkClient(
        project,
        `assert!(matches!(library::run(&library::case_driver::Executor)?.wait().await, tsonic_runtime::task::Delivery::Delivered(7)));`,
    );
});

test("insertion admits the end and element access still excludes it", () => {
    const { project, diagnostic } = emit(`
        export function read(i: uint32): int32 {
            let xs: int32[] = [4];
            xs.insert(i, 7);
            return xs[i];
        }
    `);
    assert.equal(diagnostic, null);
    const body = project.files.find(row => row.path.endsWith("m0.rs")).text;
    assert.match(body, /slice::split_check\([\s\S]*list::insert\([\s\S]*slice::check\(/);
});

test("an impossible success diverges before a branch rejoins its sibling", () => {
    const { project, diagnostic } = emit(`
        function stop(): never { throw new Error("stop"); }
        export function run(p: boolean): int32 { return p ? stop() : 1; }
    `);
    assert.equal(diagnostic, null);
    const body = project.files.find(row => row.path.endsWith("m0.rs")).text;
    assert.match(body, /if p \{ match crate::main::stop\(\)\? \{\} \} else \{ 1i32 \}/);
});

test("a record created inside a choice keeps the same backing for its later end", () => {
    const { project, diagnostic } = emit(`
        type R = { f: () => int32 };
        function one(): int32 { return 1; }
        function use(r: R | null): int32 { return r === null ? 0 : r.f(); }
        export function run(b: boolean): int32 { return b ? use({ f: one }) : use(null); }
    `);
    assert.equal(diagnostic, null);
    const body = project.files.find(row => row.path.endsWith("m0.rs")).text;
    const slots = [...body.matchAll(/let mut (space_v\d+) =/g)].map(row => row[1]);
    assert.ok(slots.length > 0);
    assert.deepEqual(slots, [...new Set(slots)]);
    assert.match(body, /let mut space_v\d+ =[\s\S]*if b \{[\s\S]*if live\d+/);
});

test("a borrowed replacement saves the destination and input until Install", () => {
    const { project, diagnostic } = emit(`import { drop } from "lang:classes";

        class R { @drop close(this: mut<R>): void {} }
        function fill(r: mut<R>): void { r = new R(); }
        export function run(): void { let r = new R(); fill(r); }
    `);
    assert.equal(diagnostic, null);
    const body = project.files.find(row => row.path.endsWith("m0.rs")).text;
    // The new value is complete before the old one leaves the place, and the old one is released once.
    assert.match(body, /(_v\d+) = [^;]+;\s*\{ let _released = std::mem::replace\(&mut \*r, \1\); \};/);
});

test("a proven impossible choice and a call without a return cannot fall through", () => {
    const { project, diagnostic } = emit(`
        function stop(): never { return stop(); }
        export function run(x: int32 | null): int32 {
            if (x === null ? true : x !== null) return x === null ? 1 : stop();
            return 2;
        }
    `);
    assert.equal(diagnostic, null);
    const body = project.files.find(row => row.path.endsWith("m0.rs")).text;
    assert.match(body, /else \{\s*unreachable!\(\);/);
    assert.match(
        body,
        /Infallible \{\s*\{\s*#\[allow\(unreachable_code\)\]\s*match crate::main::stop\(\) \{\}\s*\};\s*\}/,
    );
});

test("both arms enter a finalizer directly with the checked route", () => {
    const { project, diagnostic } = emit(`
        export function run(x: int32): int32 {
            let n: int32 = 0;
            try { n = 8 / x; } catch (e) { n = 1; } finally { n += 2; }
            return n;
        }
    `);
    assert.equal(diagnostic, null);
    const body = project.files.find(row => row.path.endsWith("m0.rs")).text;
    assert.match(body, /break 'finish(\d+) \(0u32, Ok\(None\)\);[\s\S]*break 'finish\1 \(1u32, Ok\(None\)\);/);
    assert.doesNotMatch(body, /break 'done/);
});

test("a text comparison borrows each operand, also one that is written as a copy", () => {
    const { project, diagnostic } = emit(`
export function same(a: string, b: string): boolean { return a === b; }
export function keep(a: string, b: string): boolean { return a.clone() !== b; }
export function many(xs: string[], name: string): int32 {
    let count: int32 = 0;
    for (const row of xs) if (row !== name) count += 1;
    return count;
}`);
    assert.equal(diagnostic, null);
    const text = project.files.find(file => file.path.endsWith("/m0.rs")).text;
    assert.doesNotMatch(text, /Clone::clone/);
    checkClient(
        project,
        `
        let x = Text::from("hello");
        let y = Text::from("world");
        assert!(library::same(&x, &x));
        assert!(!library::same(&x, &y));
        assert!(library::keep(&x, &y));
        assert_eq!(library::many(&vec![x.clone(), y.clone(), y], &x), 2);`,
    );
});
