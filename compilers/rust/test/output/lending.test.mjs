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
        .find(f => f.path === "app/main.rs")
        .text.split(/\n(?=pub fn )/)
        .find(part => part.startsWith("pub fn run("));
}

test("read a union field directly and preserve an explicit copy", () => {
    for (const expression of ["x.value", "x.value.clone()"]) {
        const text = caller(`
function accept(a: A | B): boolean { return is<A>(a); }
export function run(x: Row): boolean { return accept(${expression}); }`);
        if (expression.endsWith(".clone()")) {
            assert.match(text, /let (\w+) = &x\.value\.clone\(\);\s+accept\(\1\)/);
        } else {
            assert.match(text, /accept\(&x\.value\)/);
        }
        assert.doesNotMatch(text, /Loan/);
        assert.equal(text.includes(".clone()"), expression.endsWith(".clone()"));
    }
});

test("read a narrowed arm in the second read parameter", () => {
    const text = caller(`
function equal(a: A, b: A): boolean { return a.name === b.name; }
export function run(a: A, x: A | B): boolean {
    if (is<A>(x)) return equal(a, x);
    return false;
}`);
    // The tested payload is distinct from the first argument, even when
    // the Rust name suggested by the alternative is already in use.
    assert.match(text, /if let AOrBLoan::A\((a_\d+)\) = x \{\s*return equal\(a, \1\);/);
    assert.doesNotMatch(text, /(?:Clone::clone|\.clone\(\))/);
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
    assert.doesNotMatch(text, /(?:Clone::clone|\.clone\(\))/);
});

test("a returned value still owns its copy", () => {
    const text = caller("export function run(x: Row): A | B { return x.value; }");
    assert.match(text, /(?:Clone::clone|\.clone\(\))/);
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
    assert.doesNotMatch(text, /(?:Clone::clone|\.clone\(\))/);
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
            assert.deepEqual(text.match(/\b(?:check|at)(?=\()|\[1u32 as usize\]/g), ["check", "[1u32 as usize]", "at"]);
            assert.doesNotMatch(text, /\.get(_mut)?\(/);
            checkClient(
                project,
                `let mut xs = [0, 1, 0];
        assert_eq!(library::change(&mut xs)?, 4);
        assert_eq!(library::change(&mut xs[..1]).unwrap_err().to_string(), "Error: The index is out of range");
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
    assert.match(source, /::B \{ ref v, \.\. \}\) => v/);
    assert.match(source, /::A \{ ref mut a, \.\. \}\) => a, _ => unreachable!\(\)/);
    assert.match(source, /Some\([^\n]*\{ ref mut a, \.\. \}\) => a/);
    assert.doesNotMatch(source, /(?:Clone::clone|\.clone)\(/);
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
    assert.match(code, /\bfrom\(data, 0(?:u32)?\)\?/);
    assert.match(code, /\bfrom_mut\(&mut \*data, 0(?:u32)?\)\?/);
});

test("an immediate update stays on the parameter and an immediate call borrows the local", () => {
    const { project, diagnostic } = emit(`
function increment(n: mut<int32>): void { n += 1; }
export function run(): int32 { let n = 2; increment(n); return n; }`);
    assert.equal(diagnostic, null);
    const text = project.files.map(file => file.text).join("\n");
    assert.match(text, /#!\[deny\(unsafe_op_in_unsafe_fn\)\]/);
    assert.match(text, /\bincrement\(&mut n\)/);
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
    const body = project.files.find(file => file.path === "app/main.rs").text;
    assert.match(
        body,
        /match check\(i, count\) \{[^]*?Err\(\w+\) => \{\s*break 'catch\d+ \w+;[^]*?a\[i as usize\] = rhs\(&mut n\);/,
    );
    assert.equal(body.match(/rhs\(&mut n\)/g)?.length, 1);
    checkClient(project, "assert_eq!(library::run(1)?,0);assert_eq!(library::run(0)?,1);");
});

// cli/command/src/project/availability.ts, Coverage.reach. Make name() observable.
test("a failed package lookup skips the next argument and the deferred insert", () => {
    const { project, diagnostic } = emit(`
class Libraries {
    readonly packages: string[];
    constructor() { this.packages = ["app"]; }
}
class Target {
    calls: int32;
    constructor() { this.calls = 0; }
    name(this: mut<Target>): string { this.calls += 1; return "app"; }
}
class Coverage {
    inserts: int32;
    constructor() { this.inserts = 0; }
    insert(this: mut<Coverage>, owner: uint32, module: string, entry: string, name: string): int32 {
        this.inserts += 1;
        return owner === 0 && module === "main" && entry === name ? 1 : 0;
    }
    reach(this: mut<Coverage>, owner: uint32, module: string, libraries: Libraries, target: mut<Target>): int32 {
        const root = this.insert(owner, module, libraries.packages[owner], target.name());
        return root;
    }
}
export function run(owner: uint32): int32 {
    const libraries = new Libraries();
    let target = new Target();
    let coverage = new Coverage();
    try {
        const root = coverage.reach(owner, "main", libraries, target);
        return root + coverage.inserts + target.calls;
    } catch {
        return coverage.inserts + target.calls;
    }
}`);
    assert.equal(diagnostic, null);
    checkClient(project, "assert_eq!(library::run(1), 0); assert_eq!(library::run(0), 3);");
});

test("an immediate interface argument borrows the object inside its box", () => {
    const { project, diagnostic } = emit(`
interface Source { next(): int32; }
class One implements Source { constructor() {} next(): int32 { return 1; } }
function read(s: Source): int32 { return s.next(); }
export function run(): int32 { const s: Source = new One(); return read(s); }`);
    assert.equal(diagnostic, null);
    const code = project.files.find(f => f.path === "app/main.rs").text;
    assert.match(code, /\bread\(&\*s\)/);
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
    const types = project.files.find(f => f.path === "app/main.rs").text;
    assert.match(types, /fn at<'a>\(&'a self, a0: u32\) -> Result<&'a [^{]*\{ Rows::at\(self, a0\) \}/);
    assert.doesNotMatch(types, /unsafe \{/);
});

test("a checked read of never keeps its nonreturning continuation", () => {
    const { project, diagnostic } = emit("export function read(xs: never[]): int32 { return xs[0]; }");
    assert.equal(diagnostic, null);
    const code = project.files.find(f => f.path === "app/main.rs").text;
    assert.match(code, /match \*at\(xs, 0\)\? \{\}/);
    checkClient(
        project,
        `assert_eq!(library::read(&vec![]).unwrap_err().to_string(), "Error: The index is out of range");`,
    );
});

test("a raw address of the original pointer accesses no storage", () => {
    const { project, diagnostic } = emit("export function pass(x: mut<int32>): mut<int32> { return x; }");
    assert.equal(diagnostic, null);
    const code = project.files.find(f => f.path === "app/main.rs").text;
    assert.match(code, /\n    (?:x|&mut \*x)\n\}/);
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
        const claims = [...text.matchAll(/(?:Clone::clone\([^;\n]*\.source\b|\.source\)?\.clone\()/g)].length;
        assert.equal(claims, stable ? 0 : 1, text);
    }
});

function nativeReader(result, body) {
    const entry = `import { unit as nativeUnit } from "./print.rs";
import { attr, native } from "lang:attributes";
attr(native({ binds: nativeUnit, thread: "any", requires: "nothing", fails: false, reenters: false }));
export declare function unit(text: string, offset: uint32): ${result};
${body}`;
    const source = sourceProject(false, entry, ["common:text"]);
    const options = api.createOptions();
    collect(source, options);
    api.mapModule(source, "app", "./print.rs", "native", "print.rs");
    api.describeModule(source, "native", "print.rs", "print.rs", "pub fn unit() {}");
    api.declareBinding(source, "main#unit", null, "unit", "function", 2);
    const checked = api.checkSource(source);
    assert.ok(checked.assembly, JSON.stringify(checked.issue ?? checked.limit ?? checked.diagnostics));
    const names = api.programEntries(checked.assembly.program).map(row => row.name);
    api.selectEntry(options, names.indexOf("run"));
    const missing = emitUniform(checked.assembly, options);
    assert.equal(missing.project, null);
    assert.equal(missing.diagnostic.code, "RUST_LINK");
    const { instance, source: file, start } = missing.diagnostic.site;
    assert.deepEqual({ instance, file }, { instance: "app", file: "main.ts" });
    assert.ok(entry.slice(start).startsWith("unit("), entry.slice(start, start + 30));
    api.linkFunction(options, "main#unit", "crate::unit");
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
        const direct = !expression.includes(".clone()");
        const reads = text.slice(text.indexOf("fn read("));
        const body = reads.slice(0, reads.indexOf("\n}"));
        assert.match(body, /external_\d+\(/, expression);
        assert.equal(/(?:Clone::clone\([^;\n]*\.source\b|\.source\)?\.clone\()/.test(body), !direct, body);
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
    assert.doesNotMatch(text, /(?:Clone::clone\([^;\n]*\.source\b|\.source\)?\.clone\()/);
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
        const text = project.files.find(file => file.path === "app/main.rs").text;
        assert.equal(/(?:Clone::clone|\.clone\(\))/.test(text), kept, text);
        if (kept) {
            assert.match(text, /let (\w+) = x\.clone\(\);\s*let (\w+) = Some\(&\1\);\s*measure\(\2\)\s*\}/);
        } else {
            assert.match(text, /\bmeasure\(Some\(&x\)\)/);
        }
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
    assert.doesNotMatch(text, /(?:Clone::clone\([^;\n]*\.text\b|\.text\)?\.clone\()/);
});

test("both self appends read the old text twice", () => {
    for (const update of ["result += result", "result = result + result"]) {
        const { project, diagnostic } = emit(`
export function twice(s: string): string { let result = s; ${update}; return result; }`);
        assert.equal(diagnostic, null);
        const text = project.files.map(file => file.text).join("\n");
        if (update === "result += result") {
            assert.match(text, /use tsonic_runtime::(?:\{[^}]*\bjoin\b[^}]*\}|join);/);
            const snapshot = text.match(/let (\w+) = result\.clone\(\);/);
            assert.ok(snapshot, text);
            assert.ok(text.includes(`join(&[&${snapshot[1]}, &result])`), text);
        } else {
            assert.ok(text.includes("join(&[&result, &result])"), text);
            assert.doesNotMatch(text, /result\.clone\(\)/);
        }
        checkClient(project, 'assert_eq!(library::twice(&Text::from("aλ")).as_str(), "aλaλ");');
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
    const text = project.files.find(file => file.path === "app/main.rs").text;
    const loaded = [...text.matchAll(/(\w+) = load\((\d+)i32\)/g)];
    assert.deepEqual(
        loaded.map(match => match[2]),
        ["1", "2", "3"],
    );
    const [receiver, second, third] = loaded.map(match => match[1]);
    assert.ok(text.includes(receiver + ".combine(&" + second + ", &" + third + ")"), text);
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
    const text = project.files.find(file => file.path === "app/main.rs").text;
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
    const text = project.files.find(file => file.path === "app/main.rs").text;
    assert.match(text, /\badd\(&mut p\.a, (?:&mut p\.b|\w+)\)/);
    assert.doesNotMatch(text, /&raw mut/);
});

test("an empty constructor returns a literal without uninitialized storage", () => {
    const { project, diagnostic } = emit(`
class Empty { constructor() {} }
export function run(): Empty { return new Empty(); }`);
    assert.equal(diagnostic, null);
    const text = project.files.find(file => file.path === "app/main.rs").text;
    assert.match(text, /\n        Empty\n    \}/);
    assert.match(project.files.map(file => file.text).join("\n"), /pub struct Empty;/);
    assert.doesNotMatch(text, /Space::|\.read\(\)/);
});

test("a shared reference widens through the safe optional conversion", () => {
    const { project, diagnostic } = emit(`
class Row { n: int32; constructor() { this.n = 1; } }
function read(x: Row | null): int32 { return x === null ? 0 : x.n; }
export function run(x: Row): int32 { return read(x); }`);
    assert.equal(diagnostic, null);
    const code = project.files.find(file => file.path === "app/main.rs").text;
    assert.match(code, /\bread\(Some\(x\)\)/);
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
    const body = project.files.find(row => row.path === "app/main.rs").text;
    assert.match(body, / \+ [^;]* \* /);
    assert.match(body, /= divide[^;]*\)\?;/);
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
    const body = project.files.find(row => row.path === "app/main.rs").text;
    assert.match(body, /\{ let _released = first; \};\s+first = \w+;/);
});

test("a loop over a list uses the loop of Rust", () => {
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
    const body = project.files.find(row => row.path === "app/main.rs").text;
    assert.match(body, /for &item in xs \{\s*if item == 0 \{\s*continue;\s*\}\s*total \+= item;\s*\}/);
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
    const body = project.files.find(row => row.path === "app/main.rs").text;
    assert.match(body, /items\.start\(\)\.await/);
    assert.equal(body.match(/items\.give\(/g)?.length, 2);
    assert.match(
        body,
        /match (\w+)\.take\(\)\.unwrap\(\)\.next\(\) \{[\s\S]*?Advance::Item\(rest, ts0_item\) => \{\s*\1 = Some\(rest\);/,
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
    const body = project.files.find(row => row.path === "app/main.rs").text;
    assert.match(body, /\bsplit_check\([\s\S]*\binsert\([\s\S]*\bat\(/);
});

test("an impossible success diverges before a branch rejoins its sibling", () => {
    const { project, diagnostic } = emit(`
        function stop(): never { throw new Error("stop"); }
        export function run(p: boolean): int32 { return p ? stop() : 1; }
    `);
    assert.equal(diagnostic, null);
    const body = project.files.find(row => row.path === "app/main.rs").text;
    assert.match(body, /if p \{ match stop\(\)\? \{\} \} else \{ 1i32 \}/);
});

test("a record created inside a choice lives through its call", () => {
    const { project, diagnostic } = emit(`
        type R = { f: () => int32 };
        function one(): int32 { return 1; }
        function use(r: R | null): int32 { return r === null ? 0 : r.f(); }
        export function run(b: boolean): int32 { return b ? use({ f: one }) : use(null); }
    `);
    assert.equal(diagnostic, null);
    checkClient(project, "assert_eq!(library::run(true), 1); assert_eq!(library::run(false), 0);");
});

test("a borrowed replacement saves the destination and input until Install", () => {
    const { project, diagnostic } = emit(`import { drop } from "lang:classes";

        class R { @drop close(this: mut<R>): void {} }
        function fill(r: mut<R>): void { r = new R(); }
        export function run(): void { let r = new R(); fill(r); }
    `);
    assert.equal(diagnostic, null);
    const body = project.files.find(row => row.path === "app/main.rs").text;
    // The new value is complete before the old one leaves the place, and the old one is released once.
    assert.match(body, /(\w+) = [^;]+;\s*\{ let _released = replace\(&mut \*r, \1\); \};/);
});

test("a field behind a loan keeps the store when its old value needs no end", () => {
    const { project, diagnostic } = emit(`import { type Block, allocate, capacity } from "lang:storage";

        class Rows {
            private links: Block<int32>;
            constructor() { this.links = allocate<int32>(0); }
            grow(this: mut<Rows>, n: uint32): void { let links = allocate<int32>(n); this.links = move(links); }
            size(): uint32 { return capacity(this.links); }
        }
        export function run(): uint32 { let rows = new Rows(); rows.grow(4); rows.grow(9); return rows.size(); }
    `);
    assert.equal(diagnostic, null);
    checkClient(project, "assert_eq!(library::run(), 9);");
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
    const body = project.files.find(row => row.path === "app/main.rs").text;
    assert.match(body, /else \{\s*unreachable!\(\);/);
    assert.match(body, /Infallible \{\s*\{\s*#\[allow\(unreachable_code\)\]\s*match stop\(\) \{\}\s*\};\s*\}/);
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
    const body = project.files.find(row => row.path === "app/main.rs").text;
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
    const text = project.files.find(file => file.path === "app/main.rs").text;
    assert.doesNotMatch(text, /(?:Clone::clone|\.clone\(\))/);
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

test("saved text observations widen once and a loop reuses the changing argument", () => {
    const { project, diagnostic } = emit(`
class Row {
    name: string;
    constructor(name: string) { this.name = name; }
    update(this: mut<Row>): string {
        this.name += "!";
        return this.name;
    }
}
function append(dest: mut<string>, first: string | null, second: string | int32, last: string): void {
    if (first !== null && is<string>(second)) dest += first + second + last;
}
function repeat(dest: mut<string>, row: mut<Row>): void {
    for (let i: int32 = 0; i < 2; i += 1) append(dest, row.name, row.name, row.update());
}
export function run(): string {
    let row = new Row("x");
    let text = "";
    repeat(text, row);
    return text + row.name;
}`);
    assert.equal(diagnostic, null);
    checkClient(project, 'assert_eq!(library::run().as_str(), "xxx!x!x!x!!x!!");');
});

test("nullable choices preserve their payloads and calls can lend into a choice", () => {
    const { project, diagnostic } = emit(`
class Row {
    name: string | null;
    tag: string | int32 | null;
    constructor(name: string | null, tag: string | int32 | null) {
        this.name = name;
        this.tag = tag;
    }
}
function take(name: string | null, tag: string | int32 | null): string {
    return name !== null && is<string>(tag) ? name + tag : "-";
}
function choose(a: Row, b: Row): string {
    return take(a.name ?? b.name, a.tag ?? b.tag);
}
function first(items: string[]): borrow<string, items> { return items[0]; }
function word(items: string[], flag: boolean): borrow<string, items> {
    return flag ? items[1] : first(items);
}
function maybe(items: string[]): string | null {
    return first(items);
}
export function run(): string {
    const a = new Row(null, "a");
    const b = new Row("b", null);
    const items: string[] = ["c", "d"];
    return choose(a, b) + choose(b, a) + choose(b, b) + word(items, true) + word(items, false) + (maybe(items) ?? "-");
}`);
    assert.equal(diagnostic, null);
    checkClient(project, 'assert_eq!(library::run()?.as_str(), "baba-dcc");');
});

test("a scalar code can be the left operand of a comparison", () => {
    const { project, diagnostic } = emit(`
export function below(text: string, limit: uint32): boolean {
    for (const scalar of text) if (scalar.code < limit) return true;
    return false;
}`);
    assert.equal(diagnostic, null);
    checkClient(
        project,
        `
        assert!(library::below(&Text::from("λ0"), 49));
        assert!(!library::below(&Text::from("λ0"), 48));`,
    );
});

test("a deferred method takes independent local and field reads in the call", () => {
    const { project, diagnostic } = emit(`
class Total {
    n: int32;
    constructor(n: int32) { this.n = n; }
    add(this: mut<Total>, x: int32, y: int32): void { this.n += x + y; }
}
function update(out: mut<Total>, delta: int32, other: Total): void {
    out.add(delta, other.n);
}
export function run(): int32 {
    let out = new Total(1);
    const other = new Total(4);
    update(out, 2, other);
    out.add(out.n, other.n);
    return out.n;
}`);
    assert.equal(diagnostic, null);
    const text = project.files.find(row => row.path === "app/main.rs").text;
    assert.match(text, /out\.add\(delta, other\.n\)/);
    checkClient(project, "assert_eq!(library::run(), 18);");
});

test("a deferred receiver reads an immutable file constant without a temporary", () => {
    const { diagnostic, project } = emit(`
const reason = "absent";
class Report {
    present: boolean;
    constructor() { this.present = false; }
    record(this: mut<Report>, text: string): boolean {
        this.present = text === reason;
        return this.present;
    }
}
export function run(): boolean {
    let report = new Report();
    return report.record(reason);
}`);
    assert.equal(diagnostic, null);
    const text = project.files.find(row => row.path === "app/main.rs").text;
    assert.match(text, /report\.record\(&[\w:]+\)/);
    checkClient(project, "assert!(library::run());");
});

test("a second changing parameter is reborrowed in the call and remains usable", () => {
    const { diagnostic, project } = emit(`
class Total {
    n: int32;
    constructor(n: int32) { this.n = n; }
    update(this: mut<Total>, delta: int32, other: mut<Total>): void {
        this.n += delta;
        other.n += this.n;
    }
}
function apply(out: mut<Total>, delta: int32, other: mut<Total>): int32 {
    out.update(delta, other);
    out.update(delta, other);
    return other.n;
}
export function run(): int32 {
    let out = new Total(1);
    let other = new Total(4);
    return apply(out, 2, other);
}`);
    assert.equal(diagnostic, null);
    const text = project.files.find(row => row.path === "app/main.rs").text;
    assert.equal(text.match(/out\.update\(delta, (?:&mut \*)?other\)/g)?.length, 2);
    checkClient(project, "assert_eq!(library::run(), 12);");
});

test("a repeated final read through a deferred receiver keeps the earlier place available", () => {
    const { project, diagnostic } = emit(`
class Row {
    x: string;
    v: string | int32 | null;
    constructor() { this.x = "a"; this.v = "b"; }
    pick(): string | int32 {
        if (this.v === null) throw new Error("null");
        return this.v;
    }
    add(this: mut<Row>, x: string, y: string): string { this.x = x + y; return this.x; }
}
function both(out: mut<Row>, s: string): string {
    const item = s;
    return out.add(item, item);
}
function conditional(flag: boolean, input: string): string {
    const name = flag ? input : "a";
    return pair(name, flag ? name : "-");
}
function pair(a: string, b: string): string { return a + b; }
function update(out: mut<Row>): string { return out.add(out.x, "z"); }
export function run(): string {
    let out = new Row();
    const before = both(out, "a");
    const after = update(out);
    const word = out.pick();
    return before + after + conditional(true, "q") + conditional(false, "q") + (is<string>(word) ? word : "-");
}`);
    assert.equal(diagnostic, null);
    const text = project.files.find(row => row.path === "app/main.rs").text;
    assert.doesNotMatch(text, /item\.clone\(\)/);
    assert.match(text, /let item = s;\s+out\.add\(item, item\)/);
    checkClient(project, 'assert_eq!(library::run()?.as_str(), "aaaazqqa-b");');
});

test("coalescing keeps an optional owner and the selected fallback alive through the call", () => {
    const { project, diagnostic } = emit(`
import { Copy } from "lang:capabilities";
class Row implements Copy {
    readonly n: int32;
    constructor(n: int32) { this.n = n; }
}
class Pair {
    first: Row | null;
    readonly second: borrow<Row, right>;
    constructor(first: Row | null, right: Row) { this.first = first; this.second = right; }
}
function maybe(take: boolean): Row | null { return take ? new Row(10) : null; }
function read(row: Row): int32 { return row.n; }
function fallback(n: mut<int32>): Row { n += 1; return new Row(n); }
function value(pair: Pair, flag: boolean): int32 {
    return read(pair.first ?? pair.second) + read(flag ? pair.second : new Row(1));
}
export function run(): int32 {
    const row = new Row(4);
    let count: int32 = 0;
    const a = read(maybe(true) ?? fallback(count));
    const b = read(maybe(false) ?? fallback(count));
    return a + b + count + value(new Pair(null, row), true) + value(new Pair(row, row), false);
}`);
    assert.equal(diagnostic, null);
    checkClient(project, "assert_eq!(library::run(), 25);");
});

test("arm bindings named after their field retain shared and mutable shorthand", () => {
    const { project, diagnostic } = emit(`
        type Found = { payload: int32, other: int32 };
        export function inspect(value: mut<Found | null>): int32 {
            if (value === null) return 0;
            return value.payload;
        }
        export function clear(value: mut<Found | null>): void {
            if (value !== null) value.payload = 0;
        }`);
    assert.equal(diagnostic, null);
    const source = project.files.map(file => file.text).join("\n");
    assert.match(source, /\{ ref payload, \.\. \}/);
    assert.match(source, /\{ ref mut payload, \.\. \}/);
    assert.doesNotMatch(source, /payload: ref (mut )?payload\b/);
    checkClient(project, "");
});

test("discarding a borrowed copy observes its call once and preserves failure", () => {
    const { project, diagnostic } = emit(`
        import { Copy } from "lang:capabilities";
        class Packet implements Copy {
            text: string;
            constructor(text: string) { this.text = text; }
        }
        function inspect(p: Packet, count: mut<int32>, fail: boolean): borrow<Packet, p> {
            count += 1;
            if (fail) throw new Error("stop");
            return p;
        }
        export function run(fail: boolean): int32 {
            const p = new Packet("kept");
            let count: int32 = 0;
            try {
                inspect(p, count, fail);
            } catch (error) {
                count += 10;
            }
            return count;
        }`);
    assert.equal(diagnostic, null);
    const source = project.files.find(file => file.path === "app/main.rs").text;
    assert.doesNotMatch(source, /Clone::clone\([^;]*::inspect\(/);
    checkClient(project, "assert_eq!(library::run(false), 1); assert_eq!(library::run(true), 11);");
});

test("stable text operands lend across a choice without moving the field or the local", () => {
    const { project, diagnostic } = emit(`
type Info={name:string};
function same(x:Info,flag:boolean):boolean {
    return x.name===(flag?"a":"b");
}
function joinName(x:Info,flag:boolean):string {
    const name=flag?"first":"second";
    const line=name+x.name+(flag?"!":"?");
    return line+name;
}
export function run(flag:boolean):string{
    const x:Info={name:"a"};
    if(same(x,flag)!==flag)return "wrong";
    return joinName(x,flag);
}`);
    assert.equal(diagnostic, null);
    const body = project.files.find(file => file.path === "app/main.rs").text;
    assert.doesNotMatch(body, /Clone::clone|\.clone\(\)|let \w+ = x\.name;/);
    checkClient(
        project,
        `
        assert_eq!(library::run(true).as_str(), "firsta!first");
        assert_eq!(library::run(false).as_str(), "seconda?second");
    `,
    );
});

test("a text snapshot precedes the choice when one arm changes the observed field", () => {
    const { project, diagnostic } = emit(`
type Info={name:string};
function replace(x:mut<Info>):string {
    x.name="new";
    return x.name;
}
export function run(flag:boolean):string{
    let x:Info={name:"old"};
    const line=x.name+(flag?replace(x):"!");
    return line+x.name;
}`);
    assert.equal(diagnostic, null);
    checkClient(
        project,
        `
        assert_eq!(library::run(true).as_str(), "oldnewnew");
        assert_eq!(library::run(false).as_str(), "old!old");
    `,
    );
});

test("an input can hide lifetimes while a loan survives a write to its sibling's backing", () => {
    const { project, diagnostic } = emit(`
class Pair {
    left: borrow<string,a>;
    right: borrow<string,b>;
    constructor(a:string,b:string){this.left=a;this.right=b;}
}
function equal(pair:Pair):boolean{return pair.left===pair.right;}
export function run(a:string):string{
    let b="other";
    const pair=new Pair(a,b);
    if(equal(pair))return "equal";
    const first:borrow<string> = pair.left;
    b="new";
    return first;
}`);
    assert.equal(diagnostic, null);
    const code = project.files.find(file => file.path === "app/main.rs").text;
    assert.match(code, /struct Pair<'a, 'b>/);
    assert.match(code, /fn equal\(pair: &Pair\)/);
    assert.match(code, /fn new<'a, 'b>\([^)]*\) -> Pair<'a, 'b>/);
    checkClient(project, 'assert_eq!(library::run(&Text::from("left")).as_str(),"left");');
});

test("an exclusive outer reference preserves the lifetime of the loan behind it", () => {
    const { project, diagnostic } = emit(`
class View {
    text:borrow<string,s>;
    constructor(s:string){this.text=s;}
}
class Handle {
    view:mut<View,v>;
    constructor(v:mut<View>){this.view=v;}
}
function same(handle:mut<Handle>,word:string):boolean{return handle.view.text===word;}
export function run(text:string):boolean{
    let v=new View(text);
    let handle=new Handle(v);
    return same(handle,text) && v.text===text;
}`);
    assert.equal(diagnostic, null);
    const code = project.files.find(file => file.path === "app/main.rs").text;
    assert.match(code, /struct Handle<'a, 'b>/);
    assert.match(code, /view: &'a mut View<'b>/);
    assert.match(code, /fn same\(handle: &mut Handle, word: &Text\)/);
    checkClient(project, 'assert!(library::run(&Text::from("x")));');
});

test("recursive loans keep their declared lifetime through an inferred parameter", () => {
    const { project, diagnostic } = emit(`
class Node {
    n:int32;
    up:mut<Node[],up>;
    constructor(n:int32,up:mut<Node[]>){this.n=n;this.up=up;}
}
function read(head:mut<Node>):int32{
    const prior:borrow<Node> = head.up[0].up[0];
    head.n=1;
    return prior.n;
}
export function run(n:int32):int32{
    let start:Node[]=[];
    let first:Node[]=[new Node(n,start)];
    let second:Node[]=[new Node(2,first)];
    let head=new Node(3,second);
    return read(head);
}`);
    assert.equal(diagnostic, null);
    const code = project.files.find(file => file.path === "app/main.rs").text;
    assert.match(code, /fn read\(head: &mut Node\)/);
    assert.match(code, /struct Node<'a>/);
    checkClient(project, "assert_eq!(library::run(6)?,6);");
});

test("a generic reader can borrow the payload of a trait object provider", () => {
    const { project, diagnostic } = emit(`
interface Read { get():borrow<string,this>; }
class Word implements Read {
    readonly text:borrow<string,s>;
    constructor(s:string){this.text=s;}
    get():borrow<string,this>{return this.text;}
}
function first<T>(xs:T[]):borrow<T,xs>{return xs[0];}
function equal(row:Read,text:string):boolean{return row.get()===text;}
export function run(text:string):boolean{
    const words:Word[]=[new Word(text)];
    return equal(first(words),text);
}`);
    assert.equal(diagnostic, null);
    const code = project.files.map(f => f.text).join("\n");
    assert.match(code, /dyn Read/);
    assert.doesNotMatch(code, /words: (?:&)?Vec<Word<'_>>/);
    checkClient(project, 'assert!(library::run(&Text::from("word"))?);');
});
