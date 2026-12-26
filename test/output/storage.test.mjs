import assert from "node:assert/strict";
import test from "node:test";
import * as api from "@tsonic/rust";
import { sourceProject } from "../support/adapter.mjs";
import { emit } from "./source.mjs";

for (const conditional of [false, true]) {
    test("a moved capture is refilled before the next call, conditional = " + conditional, () => {
        const { project, diagnostic } = emit(`
class R {
    n: int32;
    constructor(n: int32) { this.n = n; }
    @drop end(this: mut<R>): void {}
}
function eat(r: owned<R>): void {}
export function run(): void {
    let r = new R(1);
    let k = move((take: boolean): void => {
        ${conditional ? "if (take) " : ""}{ eat(move(r)); }
        r = new R(2);
    });
    k(true);
    k(false);
}`);
        assert.equal(diagnostic, null);
        const text = project.files.map(file => file.text).join("\n");
        assert.match(text, /&raw const [^;]*environment\d+\)\.field0[^;]*\.read\(\)/);
        assert.match(text, /&raw mut [^;]*environment\d+\)\.field0[^;]*\.write\(/);
    });
}

test("a public trait includes unused requirements without a local delivery", () => {
    const { project, diagnostic } = emit(`
interface Read { number(): int32; other(x: int32): boolean; }
export function use(x: Read): int32 { return x.number(); }`);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.match(code, /trait [^{]+\{[^}]*fn [^(]+\(&self[^}]*fn [^(]+\(&self, [^)]*i32\)/);
});

test("two runtime reads borrow the same module list", () => {
    const { project, diagnostic } = emit(`
const row: int32[] = [4, 6, 8];
export function pair(i: uint32, j: uint32): int32 { return row[i] + row[j]; }`);
    assert.equal(diagnostic, null);
    const text = project.files.map(file => file.text).join("\n");
    assert.equal(text.match(/static VALUE_\d+: std::sync::LazyLock/g)?.length, 1);
    assert.equal(text.match(/vec!\[/g)?.length, 1);
    assert.match(text, /crate::tsonic_types::VALUE_\d+\.get\(\)/);
});

test("a narrowed copy does not require Clone on an excluded mutable loan", () => {
    const { project, diagnostic } = emit(`
class Edit {
    v: mut<int32, v>;
    constructor(v: mut<int32>) { this.v = v; }
}
type Member = string | int32 | Edit;
function plain(m: Member): string | int32 {
    if (is<Edit>(m)) return 0;
    return copy(m);
}
export function go(flag: boolean): int32 {
    let x: int32 = 7;
    let e = new Edit(x);
    const r = flag ? plain(e) : plain(42);
    return is<int32>(r) ? r : 0;
}`);
    assert.equal(diagnostic, null);
    const text = project.files.map(file => file.text).join("\n");
    assert.match(text, /let payload = unsafe \{ payload\.as_ref\(\) \}\.clone\(\)/);
    assert.match(text, /unreachable!\("excluded union arm"\)/);
});

test("widening a read loan keeps the borrowed object address", () => {
    const { project, diagnostic } = emit(`
class Item { n: int32; constructor(n: int32) { this.n = n; } }
function read(x: Item | int32): int32 {
    if (is<int32>(x)) return x;
    return x.n;
}
function pass(x: Item): int32 { return read(x); }
export function go(n: int32): int32 { return pass(new Item(n)); }`);
    assert.equal(diagnostic, null);
    const text = project.files.map(file => file.text).join("\n");
    assert.match(text, /enum Union_\d+_Loan/);
    assert.match(text, /core::ptr::NonNull</);
    assert.match(text, /\.as_ptr\(\)/);
});

test("loans from anonymous constants outlive the call expression", () => {
    const { project, diagnostic } = emit(`
function identity(x: string): borrow<string, x> { return x; }
export function read(): string { return identity("alive"); }`);
    assert.equal(diagnostic, null);
    const text = project.files.map(file => file.text).join("\n");
    assert.match(text, /static VALUE_\d+: tsonic_runtime::Fixed<tsonic_runtime::Text>/);
    assert.match(text, /self::VALUE_\d+\.get\(\)/);
});

test("a suspended close bypasses the catch but resumes the finalizer", () => {
    const { project, diagnostic } = emit(`
async function inner(): Task<void> {}
export async function run(): Task<int32> {
    let n: int32 = 0;
    try { await inner(); }
    catch (e) { n = 1; }
    finally { n += 2; }
    return n;
}`);
    assert.equal(diagnostic, null);
    const text = project.files.map(file => file.text).join("\n");
    assert.match(text, /if error\.closing \{[^}]*break 'finish/);
    assert.match(text, /pending\d+\.take\(\)\.expect\("pending close"\)/);
});

test("a library async entry checks for a loop even without a suspension", () => {
    const { project, diagnostic } = emit("export async function run(): Task<int32> { return 1; }");
    assert.equal(diagnostic, null);
    assert.match(project.files.find(file => file.path === "lib.rs").text, /pub async fn .*start::checked\(.*\.await/);
});

test("a library may start tasks after checking its caller's loop", () => {
    const { project, diagnostic } = emit(`
        async function work(): Task<int32> { return 3; }
        export function run(): Task<int32> { return work(); }
    `);
    assert.equal(diagnostic, null);
    assert.match(project.files.find(file => file.path === "lib.rs").text, /start::require\(.*\)\?; let result/);
    assert.ok(project.files.some(file => file.text.includes("task::begin(")));
});

test("recursive constant arms allocate the same blocks as runtime values", () => {
    const { project, diagnostic } = emit(`
        @reference class Node { child: Link | null; constructor() { this.child = null; } }
        class Link { next: Node | null; constructor() { this.next = null; } }
        const head: Link | null = new Link();
        export function first(): boolean { return head === null; }
    `);
    assert.equal(diagnostic, null);
    const source = project.files.find(file => file.path === "tsonic_types.rs").text;
    assert.match(source, /LazyLock/);
    assert.match(source, /Some\(tsonic_runtime::Block::new\(/);
});

test("zero-length fields preserve a reference class's address stride", () => {
    const { project, diagnostic } = emit(`
        @reference class Cell {
            a: int32[0];
            constructor() { this.a = []; }
        }
        export function different(): boolean {
            const cells: Cell[] = [new Cell(), new Cell()];
            return cells[0] !== cells[1];
        }
    `);
    assert.equal(diagnostic, null);
    assert.match(project.files.find(file => file.path === "tsonic_types.rs").text, /stride: .*size_of::<\(tsonic_runtime::Empty<i32>,\)>/);
});

for (const [operation, body, call] of [
    ["destructuring", "const [x] = move(xs); return x;", "items.next()"],
    ["pop", "return xs.pop();", "list::pop("],
]) {
    test(operation + " lifts a non-null element union into the nullable result enum", () => {
        const { project, diagnostic } = emit(`
            export function read(xs: owned<(int32 | string)[]>): int32 | string | null {
                ${body}
            }
        `);
        assert.equal(diagnostic, null);
        const source = project.files.find(file => file.text.includes(call)).text;
        assert.match(source, /None => None/);
        assert.match(source, /Some\(crate::tsonic_types::Union_\d+::Arm\d+\(payload\)\) => Some\(/);
    });
}

test("an async arrow starts at invocation even if it fails before waiting", () => {
    const { project, diagnostic } = emit(`
export function run(): Task<int32> {
    const work = async (): Task<int32> => { throw new Error("inside"); };
    return work();
}`);
    assert.equal(diagnostic, null);
    const text = project.files.map(file => file.text).join("\n");
    assert.match(text, /pub async fn closure_\d+\(\) -> Result<i32, tsonic_runtime::Failure>/);
    assert.match(text, /call: \|_env\| tsonic_runtime::task::begin\(closure_\d+\(\), /);
    assert.match(text, /start::require\(/);
});

for (const moveCapture of [false, true]) {
    test("async arrow copies a capture before awaiting, move = " + moveCapture, () => {
        const arrow = `async (): Task<int32> => {
            const before = counter.n;
            await pause();
            return before;
        }`;
        const { project, diagnostic } = emit(`
class Counter {
    n: int32;
    constructor(n: int32) { this.n = n; }
}
async function pause(): Task<void> {}
export function run(): Task<int32> {
    const counter = new Counter(7);
    const work = ${moveCapture ? "move(" + arrow + ")" : arrow};
    return work();
}`);
        assert.equal(diagnostic, null);
        const text = project.files.map(file => file.text).join("\n");
        assert.match(text, /pub async unsafe fn closure_\d+\(.*\*mut /);
        assert.match(text, /task::begin\(closure_\d+\(_env\.cast\(\)\)/);
        assert.match(text, /\.await/);
    });
}

test("an unclaimed async arrow result uses its release hook", () => {
    const { project, diagnostic } = emit(`
class R { @drop end(this: mut<R>): void {} }
export async function run(): Task<void> {
    const work = async (): Task<R> => new R();
    const item = await work();
}`);
    assert.equal(diagnostic, null);
    const text = project.files.map(file => file.text).join("\n");
    assert.match(text, /task::begin\(closure_\d+\(\), \|value\| \{ tsonic_runtime::Release::release/);
});

test("closing an async arrow skips its catch and runs its finalizer", () => {
    const { project, diagnostic } = emit(`
async function inner(): Task<void> {}
export function run(): Task<int32> {
    const work = async (): Task<int32> => {
        let n: int32 = 0;
        try { await inner(); }
        catch (e) { n = 1; }
        finally { n += 2; }
        return n;
    };
    return work();
}`);
    assert.equal(diagnostic, null);
    const text = project.files.map(file => file.text).join("\n");
    assert.match(text, /if error\.closing \{[^}]*break 'finish/);
    assert.match(text, /pending\d+\.take\(\)\.expect\("pending close"\)/);
});

test("an async function taken by name starts when called through a function value", () => {
    const { project, diagnostic } = emit(`
        async function f(): Task<int32> { return 1; }
        export function run(): Task<int32> {
            const g: () => Task<int32> = f;
            return g();
        }
    `);
    assert.equal(diagnostic, null);
    const text = project.files.map(file => file.text).join("\n");
    assert.match(text, /call: \|_env\| tsonic_runtime::task::begin\(crate::/);
});

test("a single formatted float does not allocate a second text", () => {
    const { project, diagnostic } = emit('export function show(x: float64): string { return `${x}`; }');
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.match(code, /number_text::show/);
    assert.doesNotMatch(code, /template\(format_args!/);
});

test("Rust callers retain the release obligation until transfer or drop", () => {
    const { project, diagnostic } = emit(`
        class Ticket {
            id: int32;
            constructor(id: int32) { this.id = id; }
            @drop close(this: mut<this>): void { this.id = 0; }
        }
        export function make(): Ticket { return new Ticket(3); }
        export function consume(value: owned<Ticket>): void {}
    `);
    assert.equal(diagnostic, null);
    const root = project.files.find(file => file.path === "lib.rs").text;
    assert.match(root, /tsonic_runtime::Owned::new\(result,/);
    assert.match(root, /unsafe \{ a0\.transfer\(\) \}/);
    assert.match(project.files.find(file => file.path === "tsonic_types.rs").text, /pub\(crate\) field0:/);
});

test("a public nullable loan uses an optional reference", () => {
    const { project, diagnostic } = emit("export function inner(s: string): borrow<string | null, s> { return s; }");
    assert.equal(diagnostic, null);
    const root = project.files.find(file => file.path === "lib.rs").text;
    assert.match(root, /Option<&'a tsonic_runtime::Text>/);
    assert.match(root, /result.map\(\|pointer\| unsafe \{ pointer.as_ref\(\) \}\)/);
});

test("a public aggregate with a stored loan retains its provider lifetime", () => {
    const { project, diagnostic } = emit(`
        class View {
            text: borrow<string>;
            constructor(text: string) { this.text = text; }
        }
        export function view(text: string): origins<View, text> { return new View(text); }
    `);
    assert.equal(diagnostic, null);
    const root = project.files.find(file => file.path === "lib.rs").text;
    assert.match(root, /<'a>\(a0: &'a tsonic_runtime::Text\)/);
    assert.match(root, /Borrowed<'a, /);
    assert.match(root, /Borrowed::bind\(result\)/);
});

for (const sliced of [false, true]) {
    test("Indexed borrows use a tagged read only with a slice delivery, slice = " + sliced, () => {
        const { project, diagnostic } = emit(`
function last(items: Indexed<string>): borrow<string, items> { return items.at(items.count() - 1); }
export function list(items: string[]): borrow<string, items> { return last(items); }
${sliced ? "export function slice(items: Slice<string>): borrow<string, items> { return last(items); }" : ""}
`);
        assert.equal(diagnostic, null);
        const text = project.files.map(file => file.text).join("\n");
        if (sliced) {
            assert.match(text, /pub enum View_\d+_Read \{ Object\(\*const dyn View_\d+\), Slice\(\*const \[tsonic_runtime::Text\]\)/);
            assert.match(text, /impl View_\d+ for \[tsonic_runtime::Text\]/);
            assert.match(text, /Self::Slice\(p\) => View_\d+::call_\d+\(unsafe \{ &\*p \}/);
            assert.doesNotMatch(text, /::Slice\(Box::new/);
        } else assert.doesNotMatch(text, /View_\d+_Read/);
    });
}

test("a spread followed by multiple values extends the original vector in order", () => {
    const { project, diagnostic } = emit(`
export function extend(n: int32): int32[] {
    let items: int32[] = [1];
    items = [...items, n, 9, n];
    return move(items);
}`);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.equal(code.match(/list::extend_one\(/g)?.length, 3);
    assert.doesNotMatch(code, /list::spread_slice/);
});

for (const scalar of [true, false]) {
    test("copy derivation follows the stored field, scalar = " + scalar, () => {
        const type = scalar ? "int32" : "string";
        const { project, diagnostic } = emit(`
class Value implements Copyable {
    field: ${type};
    constructor(x: ${type}) { this.field = x; }
}
export function duplicate(value: Value): Value { return copy(value); }`);
        assert.equal(diagnostic, null);
        const text = project.files.map(file => file.text).join("\n");
        if (scalar) assert.match(text, /#\[derive\(Clone, Copy\)\]\s+pub struct T\d+/);
        else assert.match(text, /#\[derive\(Clone\)\]\s+pub struct T\d+/);
    });
}

for (const spelling of ["Task", "Promise"]) {
    test("a synchronous main returning " + spelling + " waits for its owned task", () => {
        const { project, diagnostic } = emit(`
async function work(): Task<void> {}
export function main(): ${spelling}<void> { return work(); }`, true);
        assert.equal(diagnostic, null);
        const text = project.files.find(file => file.path === "main.rs").text;
        assert.match(text, /start::run_task\(async \{ \w+::\w+\(\)\??\.wait\(\)\.await \}\)/);
    });
}

test("an async interface implementation starts its task at the slot call", () => {
    const { project, diagnostic } = emit(`
interface Work { read(): Task<int32>; }
class Job implements Work {
    async read(): Task<int32> { return 7; }
}
function apply(job: Work): Task<int32> { return job.read(); }
export function run(): Task<int32> { return apply(new Job()); }`);
    assert.equal(diagnostic, null);
    const types = project.files.find(file => file.path === "tsonic_types.rs").text;
    assert.match(types, /fn call_0\(&self\).*task::begin\(unsafe \{ crate::\w+::\w+\(self\) \},/);
});

test("a view can be inspected and consumed without returning the underlying loan", () => {
    const { project, diagnostic } = emit(`
class View {
    text: borrow<string>;
    constructor(text: string) { this.text = text; }
}
export function make(text: string): origins<View, text> { return new View(text); }
export function inspect(v: View): boolean { return v.text.isEmpty; }
export function consume(v: owned<View>): boolean { return v.text.isEmpty; }`);
    assert.equal(diagnostic, null);
    const root = project.files.find(file => file.path === "lib.rs").text;
    assert.match(root, /a0: &\s*tsonic_runtime::Borrowed<'_, /);
    assert.match(root, /a0: tsonic_runtime::Borrowed<'_, /);
    assert.match(root, /unsafe \{ a0\.project\(\)/);
    assert.match(root, /unsafe \{ a0\.transfer\(\)/);
});

test("a shape check on a closed scalar and a nullable record uses the selected arms", () => {
    const { project, diagnostic } = emit(`
type Score = { score: int32 };
function points<T>(x: T): int32 { if (has<Score>(x)) return x.score; return 0; }
export function empty(n: int32): int32 { return points<int32>(n); }
export function read(x: Score | null): int32 { return points<Score | null>(x); }`);
    assert.equal(diagnostic, null);
    const text = project.files.map(file => file.text).join("\n");
    assert.match(text, /\.is_some\(\)/);
    assert.match(text, /\.field0/);
});

test("a partially built record keeps the first field across a failing second call", () => {
    const { project, diagnostic } = emit(`
class Part {
    value: int32;
    constructor(n: int32) { this.value = n; }
    @drop close(this: mut<this>): void { this.value = 0; }
}
function part(n: int32): Part { return new Part(12 / n); }
export function run(n: int32): int32 {
    try {
        const a = { left: part(2), right: part(n) };
        return a.left.value + a.right.value;
    } catch (error) { return -1; }
}`);
    assert.equal(diagnostic, null);
    const text = project.files.map(file => file.text).join("\n");
    assert.match(text, /Err\(error\) => \{[\s\S]*?Release::release\([\s\S]*?break 'catch/);
});

test("a sparse static with nullable text never drops the original zero in const evaluation", () => {
    const { project, diagnostic } = emit(`
function make(): (string | null)[8] {
    let a = new (string | null)[8]();
    a[3] = "three";
    a[7] = "seven";
    return move(a);
}
const words = comptime(make());
export function run(i: uint32): string { return words[i] ?? "empty"; }`);
    assert.equal(diagnostic, null);
    const text = project.files.find(file => file.path === "tsonic_types.rs").text;
    assert.match(text, /ManuallyDrop::new\(core::mem::replace\(&mut array\[3\],[\s\S]*array\[7\]/);
    assert.doesNotMatch(text, /LazyLock/);
});

test("a public multi-arm read union keeps the lifetime of the active address", () => {
    const { project, diagnostic } = emit(`
export function inspect(value: string | int32): boolean {
    if (is<string>(value)) return value.isEmpty;
    return value === 0;
}`);
    assert.equal(diagnostic, null);
    const root = project.files.find(file => file.path === "lib.rs").text;
    assert.match(root, /a0: tsonic_runtime::Borrowed<'_, crate::tsonic_types::Union_\d+_Loan>/);
    assert.match(root, /unsafe \{ a0\.transfer\(\) \}/);
});

test("an owned array of views retains the provider when consumed", () => {
    const { project, diagnostic } = emit(`
class View {
    text: borrow<string>;
    constructor(text: string) { this.text = text; }
}
export function inspect(values: owned<View[2]>): boolean { return values[0].text.isEmpty; }`);
    assert.equal(diagnostic, null);
    const root = project.files.find(file => file.path === "lib.rs").text;
    assert.match(root, /a0: tsonic_runtime::Borrowed<'_, \[crate::tsonic_types::T\d+; 2\]>/);
});

test("a call with no normal successor leaves its error edge inside the handler", () => {
    const { project, diagnostic } = emit(`
function stop(): never { throw new Error("stop"); }
export function answer(): int32 {
    try { stop(); } catch (error) { return 42; }
}`);
    assert.equal(diagnostic, null);
    const text = project.files.map(file => file.text).join("\n");
    assert.ok(text.includes('tsonic_runtime::literal_failure!(tsonic_runtime::Text::literal("stop")'));
    assert.match(text, /Result<core::convert::Infallible, tsonic_runtime::Failure>/);
    assert.match(text, /break 'catch\d+ error;[\s\S]*?unreachable!\(\)/);
});

test("equal structural records keep separate deprecation labels", () => {
    const { project, diagnostic } = emit(`
attr(deprecated("replace"), { total: deprecated("old field") });
type Old = { total: int32 };
type New = { total: int32 };
export function run(value: Old): New { return value; }`);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.match(code, /\/\/ deprecated "Old" "replace"/);
    assert.match(code, /\/\/ deprecated "Old.total" "old field"/);
    assert.doesNotMatch(code, /deprecated "New|#\[deprecated/);
});

test("the program rejects duplicate exported symbols across library roots", () => {
    const source = sourceProject(false);
    for (const name of ["one", "two"]) {
        const file = name + ".ts";
        const declaration = 'attr(cname("shared_name")); export function ' + name + '(): int32 { return 1; }';
        api.addModule(source, name, file, Buffer.from(declaration));
        api.addRoot(source, name, file);
    }
    const checked = api.checkSource(source);
    assert.equal(checked.program, null);
    const [issue] = checked.diagnostics;
    assert.equal(issue.code, "ATTR03");
    assert.deepEqual(new Set([issue.site.instance, issue.related[0].instance]), new Set(["one", "two"]));
});

test("a native scalar reader borrows the field only across plain argument reads", () => {
    for (const [expression, result] of [
        ["this.source, this.at", "uint32"], ["copy(this.source), this.at", "uint32"],
        ["this.source, this.index()", "uint32"], ["this.source, this.at", "string"],
        ["this.source, this.at", "borrow<string, text>"],
    ]) {
        const source = sourceProject(false);
        const declaration = `export declare function unit(text: string, offset: uint32): ${result};`;
        api.addModule(source, "project", "main.ts", Buffer.from(`import { unit } from "./units";
class Reader {
    source: string;
    at: uint32;
    constructor(s: string) { this.source = s; this.at = 0; }
    index(): uint32 { return this.at; }
    read(): uint32 { return unit(${expression})${result === "uint32" ? "" : ".byteCount"}; }
}
export function run(s: string): uint32 { const o = new Reader(s); return o.read(); }`));
        api.addModule(source, "project", "units.ts", Buffer.from(declaration));
        api.addRoot(source, "project", "main.ts");
        api.nameItems(source, "project", "units.ts", declaration);
        api.nameItem(source, "unit", "native#unit");
        api.stateFact(source, "native#unit", "whole", 0, "fails", "no");
        api.stateFact(source, "native#unit", "whole", 0, "reenters", "no");
        api.stateRequires(source, "native#unit", "whole", 0, "nothing", null);
        api.stateThread(source, "native#unit", "any", 0);
        api.stateFact(source, "native#unit", "input", 0, "escapes", result.startsWith("borrow") ? "result" : "no");
        const checked = api.checkSource(source);
        assert.ok(checked.program, JSON.stringify(checked.diagnostics));
        const options = api.createOptions();
        api.selectEntry(options, 0);
        const missing = api.emitRust(checked.program, options);
        assert.equal(missing.project, null);
        assert.equal(missing.diagnostic.code, "RUST_LINK");
        assert.equal(missing.diagnostic.site.source, "units.ts");
        api.linkInstance(options, 0, "crate::unit");
        for (let i = 0; i < 3; i++) api.linkValue(options, "direct");
        api.linkNeeds(options, "none", null);
        const { project, diagnostic } = api.emitRust(checked.program, options);
        assert.equal(diagnostic, null);
        const text = project.files.map(file => file.text).join("\n");
        // For an escaping result the verifier already borrowed the field.
        // Do not turn that loan into one of an intermediate owned copy.
        if (result.startsWith("borrow")) assert.match(text, /-> \*const tsonic_runtime::Text/);
        const direct = expression === "this.source, this.at";
        assert.equal(/&raw const .*\.field0;/.test(text), direct, expression);
        assert.equal(/Clone::clone\(.*\.field0\)/.test(text), !direct, expression);
    }
});

test("a small receiver gets an inline hint and the free entry stays unmarked", () => {
    const { project, diagnostic } = emit(`
class Item { next(n: int32): int32 { return n + 1; } }
export function run(n: int32): int32 { return new Item().next(n); }`);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.match(code, /#\[inline\]\s+pub fn f\d+\(mut _v\d+: &/);
    assert.doesNotMatch(code, /inline\(always\)|#\[inline\]\s+pub fn entry_/);
});

test("a single integer and the byte count of a temporary slice use direct runtime paths", () => {
    const { project, diagnostic } = emit(`
        export function show(x: int32): string { return \`\${x}\`; }
        export function cut(text: string, other: string): uint32 {
            const a = other.find("{");
            const b = text.find("}");
            if (a !== null && b !== null) return text.slice(a, b).byteCount;
            return 0;
        }
        export function keep(text: string, other: string): string {
            const a = other.find("{");
            const b = text.find("}");
            if (a !== null && b !== null) return text.slice(a, b);
            return "";
        }
    `);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.match(code, /Text::integer\(/);
    assert.match(code, /position::slice_byte_count\(.*"main.ts:\d+:\d+"\)\?/);
    assert.match(code, /position::slice\(/);
});

test("two stored loans tie their providers but leave a third read independent", () => {
    const { project, diagnostic } = emit(`
        class Pair { x: borrow<string, a>; y: borrow<string, b>;
            constructor(a: string, b: string) { this.x = a; this.y = b; } }
        export function pair(a: string, b: string, c: string): origins<Pair, a | b> { return new Pair(a, b); }
    `);
    assert.equal(diagnostic, null);
    assert.match(project.files.find(file => file.path === "lib.rs").text, /a0: &'a tsonic_runtime::Text, a1: &'a tsonic_runtime::Text, a2: &\s*tsonic_runtime::Text.*Borrowed<'a,/);
});
