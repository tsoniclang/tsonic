import { emitText } from "./source.mjs";
import assert from "node:assert/strict";
import test from "node:test";
import * as api from "@tsonic/rust";
import { sourceProject } from "../support/adapter.mjs";
import { emit, checkClient } from "./source.mjs";
import { heap, runClient } from "../support/build.mjs";

for (const conditional of [false, true]) {
    test("a moved capture is refilled before the next call, conditional = " + conditional, () => {
        const { project, diagnostic } = emit(`import { drop } from "lang:classes";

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
    assert.match(text, /\(\*crate::tsonic_types::VALUE_\d+\)/);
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
    return m.clone();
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

test("a generic conversion can leave a bare payload or a tagged union", async () => {
    const { shared } = await import("../support/adapter.mjs");
    const { readCases } = await shared("read.mjs");
    const [row] = await readCases(["ownership/control/departures:widen-after-substitution"]);
    const { project, diagnostic } = emit(row.content.source);
    assert.equal(diagnostic, null);
    const text = project.files.map(file => file.text).join("\n");
    assert.match(text, /Some\(payload\) => payload/);
    assert.match(
        text,
        /Some\(crate::tsonic_types::Union_\d+::[A-Za-z]+_[0-9a-f]{8}\(payload\)\) => crate::tsonic_types::Union_/,
    );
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
    assert.match(text, /static VALUE_\d+: tsonic_runtime::Text =/);
    assert.match(text, /self::VALUE_\d+\b/);
});

test("a library async entry without a suspension needs no ambient loop", () => {
    const { project, diagnostic } = emit("export async function run(): Task<int32> { return 1; }");
    assert.equal(diagnostic, null);
    const entry = project.files.find(file => file.path === "lib.rs").text;
    assert.match(entry, /pub fn run\(\) -> Result<tsonic_runtime::task::Task<i32>, tsonic_runtime::Failure>/);
    assert.match(entry, /tsonic_runtime::task::started\(crate::\w+::\w+\(\),/);
    assert.doesNotMatch(entry, /async fn run|start::checked/);
});

test("a returned task starts without an ambient loop", () => {
    const { project, diagnostic } = emit(`
        async function work(): Task<int32> { return 3; }
        export function run(): Task<int32> { return work(); }
    `);
    assert.equal(diagnostic, null);
    assert.doesNotMatch(project.files.find(file => file.path === "lib.rs").text, /start::require/);
    assert.ok(project.files.some(file => file.text.includes("task::started(")));
});

test("recursive constant arms allocate the same blocks as runtime values", () => {
    const { project, diagnostic } = emit(`import { reference } from "lang:classes";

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
    const { project, diagnostic } = emit(`import { reference } from "lang:classes";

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
    assert.match(
        project.files.find(file => file.path === "tsonic_types.rs").text,
        /ts0_stride: .*size_of::<\(tsonic_runtime::Empty<i32>,\)>/,
    );
});

for (const [operation, body, call] of [
    ["destructuring", "const [x] = move(xs); return x;", "items.next()"],
    ["pop", "return xs.pop();", ".pop()"],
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
        assert.match(
            source,
            /Some\(crate::tsonic_types::Union_\d+::(?:Int32_1adaaabc|String_1027a409)\(payload\)\) => Some\(/,
        );
    });
}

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
        assert.match(text, /task::started\(closure_\d+\(_env\.cast\(\)\)/);
        assert.match(text, /\(\*environment\d+\)\.field0[\s\S]*task::local\([\s\S]*\.wait\(\)\.await/);
        checkClient(
            project,
            `let task = unsafe { library::run()?.transfer() };
        assert!(matches!(task.wait().await, tsonic_runtime::task::Delivery::Delivered(7)));`,
        );
    });
}

test("an unclaimed async arrow result uses its release hook", () => {
    const { project, diagnostic } = emit(`import { drop } from "lang:classes";

class R { @drop end(this: mut<R>): void {} }
export async function run(): Task<void> {
    const work = async (): Task<R> => new R();
    const item = await work();
}`);
    assert.equal(diagnostic, null);
    const text = project.files.map(file => file.text).join("\n");
    assert.match(text, /task::started\(closure_\d+\(\), \|value\| \{ tsonic_runtime::Release::release/);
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
    assert.match(text, /call: \|_env\| tsonic_runtime::task::started\(crate::/);
});

test("a single formatted float does not allocate a second text", () => {
    const { project, diagnostic } = emit("export function show(x: float64): string { return `${x}`; }");
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.match(code, /number_text::show/);
    assert.doesNotMatch(code, /template\(format_args!/);
});

test("Rust callers retain the release obligation until transfer or drop", () => {
    const { project, diagnostic } = emit(`import { drop } from "lang:classes";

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
    assert.match(project.files.find(file => file.path === "tsonic_types.rs").text, /pub\(crate\) id:/);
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
            assert.match(
                text,
                /pub enum View_\d+_Read \{ Object\(\*const dyn View_\d+\), Slice\(\*const \[tsonic_runtime::Text\]\)/,
            );
            assert.match(text, /impl View_\d+ for \[tsonic_runtime::Text\]/);
            assert.match(text, /Self::Slice\(p\) => View_\d+::call_\d+\(unsafe \{ &\*p \}/);
            assert.doesNotMatch(text, /::Slice\(Box::new/);
        } else {
            assert.doesNotMatch(text, /View_\d+_Read/);
        }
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
    assert.doesNotMatch(code, /list::spread/);
    checkClient(project, `assert_eq!(library::extend(7), [1, 7, 9, 7]);`);
});

for (const scalar of [true, false]) {
    test("copy derivation follows the stored field, scalar = " + scalar, () => {
        const type = scalar ? "int32" : "string";
        const { project, diagnostic } = emit(`
class Value implements Clone {
    field: ${type};
    constructor(x: ${type}) { this.field = x; }
}
export function duplicate(value: Value): Value { return value.clone(); }`);
        assert.equal(diagnostic, null);
        const text = project.files.map(file => file.text).join("\n");
        if (scalar) {
            assert.match(text, /#\[derive\(Clone, Copy\)\]\s+pub struct Value/);
        } else {
            assert.match(text, /#\[derive\(Clone\)\]\s+pub struct Value/);
        }
    });
}

test("a synchronous main returning Task waits for its owned task", () => {
    const { project, diagnostic } = emit(
        `
async function work(): Task<void> {}
export function main(): Task<void> { return work(); }`,
        true,
    );
    assert.equal(diagnostic, null);
    const text = project.files.find(file => file.path === "main.rs").text;
    assert.match(text, /start::plain\(\|\| \{ \w+::\w+\(\)/);
    assert.ok(project.files.some(file => file.text.includes(".wait().await")));
});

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
    assert.match(types, /fn call_0\(&self\).*task::started\(unsafe \{ crate::\w+::\w+\(self\) \},/);
});

test("a view can be inspected and consumed without returning the underlying loan", () => {
    const { project, diagnostic } = emitText(`
class View {
    text: borrow<string>;
    constructor(text: string) { this.text = text; }
}
export function make(text: string): origins<View, text> { return new View(text); }
export function inspect(v: View): boolean { return v.text.isEmpty(); }
export function consume(v: owned<View>): boolean { return v.text.isEmpty(); }`);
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
    assert.match(text, /if let Some\(_\) = \w+ \{/);
    assert.match(text, /\.score/);
});

test("a partially built record keeps the first field across a failing second call", () => {
    const { project, diagnostic } = emit(`import { drop } from "lang:classes";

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
    assert.match(text, /Err\(ts0_error\) => \{[\s\S]*?Release::release\([\s\S]*?break 'catch/);
});

test("a sparse static with nullable text never drops the original zero in const evaluation", () => {
    const { project, diagnostic } = emit(`import { comptime } from "lang:comptime";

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
    const { project, diagnostic } = emitText(`
export function inspect(value: string | int32): boolean {
    if (is<string>(value)) return value.isEmpty();
    return value === 0;
}`);
    assert.equal(diagnostic, null);
    const root = project.files.find(file => file.path === "lib.rs").text;
    assert.match(root, /a0: tsonic_runtime::Borrowed<'_, crate::tsonic_types::Union_\d+_Loan>/);
    assert.match(root, /unsafe \{ a0\.transfer\(\) \}/);
});

test("an owned array of views retains the provider when consumed", () => {
    const { project, diagnostic } = emitText(`
class View {
    text: borrow<string>;
    constructor(text: string) { this.text = text; }
}
export function inspect(values: owned<View[2]>): boolean { return values[0].text.isEmpty(); }`);
    assert.equal(diagnostic, null);
    const root = project.files.find(file => file.path === "lib.rs").text;
    assert.match(root, /a0: tsonic_runtime::Borrowed<'_, \[crate::tsonic_types::View; 2\]>/);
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
    runClient(project, "fn main() { assert_eq!(library::answer(), 42); }");
});

test("equal structural records keep separate deprecation labels", () => {
    const { project, diagnostic } = emit(`import { attr, deprecated } from "lang:attributes";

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
        const declaration = 'attr(cname("shared_name")); export function ' + name + "(): int32 { return 1; }";
        api.addModule(source, name, file, Buffer.from(declaration));
        api.addRoot(source, name, file);
    }
    const checked = api.checkSource(source);
    assert.equal(checked.assembly, null);
    const [issue] = checked.diagnostics;
    assert.equal(issue.code, "ATTR03");
    assert.deepEqual(new Set([issue.site.instance, issue.related[0].instance]), new Set(["one", "two"]));
});

test("only the small receiver gets an automatic hint beside a task, a generator and a free entry", () => {
    const { project, diagnostic } = emit(`import { Sequence } from "lang:sequences";

class Item { next(n: int32): int32 { return n + 1; } }
export async function work(): Task<int32> { return 3; }
export function* nums(): Sequence<int32> { yield 2; }
export function run(n: int32): int32 { return new Item().next(n); }`);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.match(code, /#\[inline\]\s+pub\(crate\) fn next\(&self, n: i32\)/);
    assert.equal(code.match(/#\[inline(?:\(always\))?\]\s+pub\b/g)?.length, 1);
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
    assert.match(code, /position::slice_byte_count\(.*"main.ts:6:50"/);
    assert.match(code, /position::slice\(.*"main.ts:12:50"/);
    runClient(
        project,
        `${heap}
fn main() {
    use tsonic_runtime::Text;
    let value = Text::from(format!("{{{}}}", "λ".repeat(4096)).as_str());
    let baseline = heap::ALLOCATIONS.load(Relaxed);
    let count = library::cut(&value, &value).unwrap();
    assert_eq!(baseline, heap::ALLOCATIONS.load(Relaxed));
    assert_eq!(count, 8193);
    assert_eq!(library::keep(&value, &value).unwrap().as_str().len(), count as usize);
    for (text, other) in [("{}", "{x}"), ("}{", "}{")] {
        let (a,b) = (Text::from(text), Text::from(other));
        let (x,y) = (library::cut(&a,&b).unwrap_err(), library::keep(&a,&b).unwrap_err());
        assert_eq!((x.place(),y.place()), ("main.ts:6:50","main.ts:12:50"));
        assert_eq!(x.message().as_str(), y.message().as_str());
    }
}`,
    );
});

test("two stored loans tie their providers but leave a third read independent", () => {
    const { project, diagnostic } = emit(`
        class Pair { x: borrow<string, a>; y: borrow<string, b>;
            constructor(a: string, b: string) { this.x = a; this.y = b; } }
        export function pair(a: string, b: string, c: string): origins<Pair, a | b> { return new Pair(a, b); }
    `);
    assert.equal(diagnostic, null);
    assert.match(
        project.files.find(file => file.path === "lib.rs").text,
        /a0: &'a tsonic_runtime::Text, a1: &'a tsonic_runtime::Text, a2: &\s*tsonic_runtime::Text.*Borrowed<'a,/,
    );
});

test("contained calls retain pinned frames through moves, close and a loop", async () => {
    const { project, diagnostic } = emit(`
async function one(): Task<int32> { return 1; }
async function recur(n: int32): Task<int32> {
    if (n === 0) return 0;
    return 1 + await recur(n - 1);
}
export async function run(): Task<int32> {
    { const unused = one(); }
    let sum: int32 = 0;
    for (let i: int32 = 0; i < 3; i += 1) {
        const pending = one();
        sum += await move(pending);
    }
    return sum + await recur(4);
}`);
    assert.equal(diagnostic, null);
    const text = project.files.find(file => file.path.endsWith("/m0.rs")).text;
    assert.doesNotMatch(text, /task::ready/);
    assert.equal(text.match(/task::local\(/g)?.length, 3, text);
    assert.equal(text.match(/task::started\(/g)?.length, 1, text);
    runClient(
        project,
        `
fn main() {
    let answer = library::case_driver::finish(async {
        match library::run(&library::case_driver::Executor)?.wait().await {
            tsonic_runtime::task::Delivery::Delivered(n) => Ok(n),
            _ => panic!("undelivered task")
        }
    }).unwrap();
    assert_eq!(answer, 7);
}`,
    );
});

test("a fully initialized constructor ends its separate fields if the next call fails", () => {
    const { project, diagnostic } = emit(`import { Arc, Weak } from "common:arc";
import { Mutex } from "common:mutex";
import { Clone } from "lang:capabilities";

class State { running: boolean; constructor() { this.running = false; } }
function check(fail: boolean): void { if (fail) throw new Error("after"); }
class Branch implements Clone {
    readonly weak: Weak<Mutex<State>>;
    constructor(state: Arc<Mutex<State>>, fail: boolean) {
        this.weak = state.downgrade();
        let guard = state.value.lock();
        guard.value.running = true;
        check(fail);
    }
}
export function branch(fail: boolean): boolean {
    const state = new Arc<Mutex<State>>(new Mutex<State>(new State()));
    const branch = new Branch(state, fail);
    return branch.weak.upgrade() !== null;
}`);
    assert.equal(diagnostic, null);
    runClient(
        project,
        `
fn main() {
    library::case_driver::finish(async {
        assert!(library::branch(false)?);
        assert_eq!(library::branch(true).unwrap_err().message().as_str(), "after");
        Ok(())
    }).unwrap();
}`,
    );
});
