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
        assert.match(text, /\beat\(environment\.field0\.take\(\)\.unwrap\(\)\);/);
        assert.match(text, /environment\.field0 = (?:Some\(|\w+;)/);
        checkClient(project, "library::run();");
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
    assert.equal(text.match(/static ROW: LazyLock/g)?.length, 1);
    assert.equal(text.match(/vec!\[/g)?.length, 1);
    assert.match(text, /\(\*ROW\)/);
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
    assert.match(text, /::String\(\(\*string\)\.to_owned\(\)\)/);
    assert.doesNotMatch(text, /let payload =/);
    assert.match(text, /unreachable!\("excluded union arm"\)/);
});

test("a generic conversion can leave a bare payload or a tagged union", async () => {
    const { shared } = await import("../support/adapter.mjs");
    const { readCases } = await shared("read.mjs");
    const [row] = await readCases(["ownership/control/departures:widen-after-substitution"]);
    const { project, diagnostic } = emit(row.content.source);
    assert.equal(diagnostic, null);
    const text = project.files.map(file => file.text).join("\n");
    assert.equal(text.match(/\bfn f</g)?.length, 1);
    assert.match(text, /type Payload = K;/);
    assert.match(text, /type Payload = (?:KOrT2|T2OrK)<T2>;/);
    assert.match(text, /is_none\(\)/);
    checkClient(project, "assert_eq!(library::run(), 47);");
});

test("a joined union is selected by the full tuple of generic arms", () => {
    const { project, diagnostic } = emit(`
class First { n: int32; constructor() { this.n = 17; } }
class Second {}
function which<T, U>(x: owned<T | U | null>): T | U | null {
    if (x === null) return null;
    return move(x);
}
function inspect<T>(x: owned<T | First | null>): int32 {
    if (is<First>(x)) return x.n;
    return 0;
}
export function run(): boolean {
    const one = which<First, First>(new First());
    const two = which<First, Second>(new Second());
    return one !== null && is<Second>(two)
        && inspect<First>(new First()) === 17
        && inspect<Second>(new First()) === 17
        && inspect<Second>(new Second()) === 0;
}`);
    assert.equal(diagnostic, null);
    const text = project.files.map(file => file.text).join("\n");
    assert.equal(text.match(/\bfn which</g)?.length, 1);
    assert.match(text, /type Payload = First;/);
    assert.match(text, /type Payload = (?:FirstOrSecond|SecondOrFirst)<Second>;/);
    checkClient(project, "assert!(library::run());");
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
    assert.match(text, /enum (?:ItemOrInt32|Int32OrItem)Loan/);
    assert.match(text, /\bread\((?:ItemOrInt32|Int32OrItem)Loan::Item\(x\)\)/);
    assert.doesNotMatch(text, /(?:Clone::clone|\.clone)\(/);
});

test("a literal supplies a static string loan and an owned return", () => {
    const { project, diagnostic } = emit(`
function identity(x: string): borrow<string, x> { return x; }
export function read(): string { return identity("alive"); }`);
    assert.equal(diagnostic, null);
    const text = project.files.map(file => file.text).join("\n");
    assert.match(text, /identity\("alive"\)/);
    assert.doesNotMatch(text, /String::from\("alive"\)|"alive"\.to_owned\(\)/);
    runClient(project, 'fn main() { let value: String = library::read(); assert_eq!(value, "alive"); }');
});

test("a library async entry without a suspension needs no ambient loop", () => {
    const { project, diagnostic } = emit("export async function run(): Task<int32> { return 1; }");
    assert.equal(diagnostic, null);
    const entry = project.files.find(file => file.path === "lib.rs").text;
    assert.match(entry, /pub fn run\(\) -> Result<Task<i32>, Failure>/);
    assert.match(entry, /started\(crate::\w+::\w+\(\),/);
    assert.doesNotMatch(entry, /async fn run|start::checked/);
});

test("a returned task starts without an ambient loop", () => {
    const { project, diagnostic } = emit(`
        async function work(): Task<int32> { return 3; }
        export function run(): Task<int32> { return work(); }
    `);
    assert.equal(diagnostic, null);
    assert.doesNotMatch(project.files.find(file => file.path === "lib.rs").text, /start::require/);
    assert.ok(project.files.some(file => /\bstarted\(/.test(file.text)));
});

test("recursive constant arms allocate the same blocks as runtime values", () => {
    const { project, diagnostic } = emit(`import { reference } from "lang:classes";

        @reference class Node { child: Link | null; constructor() { this.child = null; } }
        class Link { next: Node | null; constructor() { this.next = null; } }
        const head: Link | null = new Link();
        export function first(): boolean { return head === null; }
    `);
    assert.equal(diagnostic, null);
    const source = project.files.find(file => file.path === "app/main.rs").text;
    assert.match(source, /LazyLock/);
    assert.match(source, /Some\(Block::new\(/);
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
        project.files.find(file => file.path === "app/main.rs").text,
        /_ts0_stride: .*size_of::<\(Empty<i32>,\)>/,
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
        assert.doesNotMatch(source, /(?:Clone::clone|\.clone)\(/);
        checkClient(project, "");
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
        assert.match(text, /let before = environment\.field0;\s*let \w+ = pause\(\);\s*async move \{/);
        checkClient(
            project,
            `let task = library::run(&library::case_driver::Executor).transfer();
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
    // The caller waits for the arrow in place, so no task is made and the result ends in its scope.
    assert.match(text, /let item = \w+;\s*\{ let _released = item; \};/);
    assert.match(text, /impl Drop for R \{/);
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
    assert.match(text, /::Plain\(\|\| started\(f\(\),/);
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
    assert.match(root, /\bOwned::new\(result,/);
    assert.match(root, /::consume\(a0\.transfer\(\)\)/);
    assert.match(project.files.find(file => file.path === "app/main.rs").text, /pub\(crate\) id:/);
});

test("a public nullable loan uses an optional reference", () => {
    const { project, diagnostic } = emit("export function inner(s: string): borrow<string | null, s> { return s; }");
    assert.equal(diagnostic, null);
    const root = project.files.find(file => file.path === "lib.rs").text;
    assert.match(root, /Option<&'a str>/);
    assert.match(root, /let result = crate::main::inner\(a0\); result \}/);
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
    assert.match(root, /<'a>\(a0: &'a str\)/);
    assert.match(root, /Borrowed<'a, /);
    assert.match(root, /Borrowed::bind\(result\)/);
});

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
    test("a class that states Clone copies its field as the type of the field needs, scalar = " + scalar, () => {
        const type = scalar ? "int32" : "string";
        const { project, diagnostic } = emit(`
class Value implements Clone {
    field: ${type};
    constructor(x: ${type}) { this.field = x; }
}
export function duplicate(value: Value): Value { return value.clone(); }`);
        assert.equal(diagnostic, null);
        const text = project.files.map(file => file.text).join("\n");
        assert.match(text, scalar ? /= \w+\.field;/ : /= \w+\.field\.to_owned\(\);/);
        // rustc derives nothing here. The clone of the class is the only one, a derived one would be a second.
        assert.doesNotMatch(text, /#\[derive\([^)]*\)\]\s+pub struct Value/);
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
    assert.match(text, /use tsonic_runtime::start::(?:\{[^}]*\bplain\b[^}]*\}|plain);/);
    const [, entry] = text.match(/\bplain\(\|\| \{ ([\w:]+)::start\(\) \}\)/);
    const stem = entry.split("::").at(-1);
    const module = project.files.find(file => file.path.endsWith(`/${stem}.rs`) && file.text.includes("fn start("));
    assert.ok(module, text);
    assert.match(module.text, /\bmain\(\)/);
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
    const types = project.files.find(file => file.path === "app/main.rs").text;
    assert.match(types, /fn read\(&self\) -> Task<i32> \{ Job::read\(self\) \}/);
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
    assert.match(root, /a0: &\s*Borrowed<'_, /);
    assert.match(root, /a0: Borrowed<'_, /);
    assert.match(root, /::inspect\(a0\.project\(\)\)/);
    assert.match(root, /::consume\(a0\.transfer\(\)\)/);
});

test("a shape check on a closed scalar and a nullable record uses the selected arms", () => {
    const { project, diagnostic } = emit(`
type Score = { score: int32 };
function points<T>(x: T): int32 { if (has<Score>(x)) return x.score; return 0; }
function forwarded<U>(x: U): int32 { return points<U>(x); }
export function empty(n: int32): int32 { return points<int32>(n); }
export function read(x: Score | null): int32 { return forwarded<Score | null>(x); }
export function sample(): int32 { const v: Score = { score: 42 }; return read(v); }`);
    assert.equal(diagnostic, null);
    const text = project.files.map(file => file.text).join("\n");
    assert.equal(text.match(/\bfn points</g)?.length, 1);
    assert.match(text, /Some\(item\) => Some\(&item\.(?:r#)?score\)/);
    checkClient(
        project,
        "assert_eq!(library::empty(3), 0); assert_eq!(library::read(None), 0); assert_eq!(library::sample(), 42);",
    );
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
    assert.match(
        text,
        /let ([a-zA-Z_]\w*) = match self::part\(2i32\)[\s\S]*?\{ let _released = \1; \};\s*break 'catch\d+ ts0_error;/,
    );
});

test("a sparse static initializes owned nullable text once without dropping the displaced zero", () => {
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
    const text = project.files.find(file => file.path === "app/main.rs").text;
    assert.match(text, /ManuallyDrop::new\(replace\(&mut array\[3\],[\s\S]*array\[7\]/);
    assert.equal(text.match(/static WORDS: LazyLock<\[Option<String>; 8\]>/g)?.length, 1);
    runClient(
        project,
        `fn main() {
        assert_eq!(library::run(3).unwrap(), "three");
        assert_eq!(library::run(0).unwrap(), "empty");
        assert_eq!(library::run(7).unwrap(), "seven");
        assert_eq!(library::run(3).unwrap(), "three");
        assert!(library::run(8).is_err());
    }`,
    );
});

test("a public multi-arm read union keeps the lifetime of the active address", () => {
    const { project, diagnostic } = emitText(`
export function inspect(value: string | int32): boolean {
    if (is<string>(value)) return value.isEmpty();
    return value === 0;
}`);
    assert.equal(diagnostic, null);
    const root = project.files.find(file => file.path === "lib.rs").text;
    assert.match(root, /a0: Borrowed<'_, (?:Int32OrString|StringOrInt32)Loan>/);
    assert.match(root, /::inspect\(a0\.transfer\(\)\)/);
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
    assert.match(root, /a0: Borrowed<'_, \[View; 2\]>/);
});

test("a call with no normal successor leaves its error edge inside the handler", () => {
    const { project, diagnostic } = emit(`
function stop(): never { throw new Error("stop"); }
export function answer(): int32 {
    try { stop(); } catch (error) { return 42; }
}`);
    assert.equal(diagnostic, null);
    const text = project.files.map(file => file.text).join("\n");
    assert.ok(text.includes('literal_failure!("stop")'));
    assert.match(text, /Result<Infallible, Failure>/);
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
        const declaration =
            'import { attr, cname } from "lang:attributes"; attr(cname("shared_name")); export function ' +
            name +
            "(): int32 { return 1; }";
        api.addModule(source, "project", file, Buffer.from(declaration));
        api.addRoot(source, "project", file);
    }
    const checked = api.checkSource(source);
    assert.equal(checked.assembly, null);
    const [issue] = checked.diagnostics;
    assert.equal(issue.code, "ATTR03");
    assert.deepEqual(new Set([issue.site.module, issue.related[0].module]), new Set(["one.ts", "two.ts"]));
});

test("each small synchronous function gets one hint, and the step of a task or a generator gets none", () => {
    const { project, diagnostic } = emit(`import { Sequence } from "lang:sequences";

class Item { next(n: int32): int32 { return n + 1; } }
export async function work(): Task<int32> { return 3; }
export function* nums(): Sequence<int32> { yield 2; }
export function run(n: int32): int32 { return new Item().next(n); }`);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.match(code, /#\[inline\]\s+pub\(crate\) fn next\(&self, n: i32\)/);
    assert.match(code, /#\[inline\]\s+pub fn run\(n: i32\)/);
    assert.doesNotMatch(code, /#\[inline(?:\(always\))?\]\s+#\[inline/);
    assert.doesNotMatch(
        code,
        /#\[inline(?:\(always\))?\]\s+(?:pub(?:\(crate\))? )?(?:async fn|fn (?:poll|step|resume)\b)/,
    );
});

test("position reads allocate nothing and an owned slice allocates once", () => {
    const { project, diagnostic } = emitText(`
        export function cut(text: string, other: string): uint32 {
            const a = other.find("{");
            const b = text.find("}");
            if (a !== null && b !== null) return text.slice(a, b).byteCount();
            return 0;
        }
        export function width(text: string, other: string): uint32 {
            const a = other.find("{");
            const b = text.find("}");
            if (a === null || b === null || a.compare(b) > 0) return 0;
            return text.offset8(b) - text.offset8(a);
        }
        export function look(text: string, other: string): boolean {
            return other.find("{") !== null && text.find("}") !== null;
        }
        export function keep(text: string, other: string): string {
            const a = other.find("{");
            const b = text.find("}");
            if (a !== null && b !== null) return text.slice(a, b);
            return "";
        }
    `);
    assert.equal(diagnostic, null);
    runClient(
        project,
        `${heap}
fn main() {
    let value = format!("{{{}}}", "λ".repeat(4096));
    let start = heap::ALLOCATIONS.load(Relaxed);
    assert!(library::look(&value, &value));
    let search = heap::ALLOCATIONS.load(Relaxed) - start;
    let count = library::width(&value, &value).unwrap();
    assert_eq!(heap::ALLOCATIONS.load(Relaxed) - start, 2 * search);
    assert_eq!(count, 8193);
    let before_cut = heap::ALLOCATIONS.load(Relaxed);
    assert_eq!(library::cut(&value, &value).unwrap(), count);
    assert_eq!(heap::ALLOCATIONS.load(Relaxed) - before_cut, search + 1);
    let before_keep = heap::ALLOCATIONS.load(Relaxed);
    let kept = library::keep(&value, &value).unwrap();
    assert_eq!(heap::ALLOCATIONS.load(Relaxed) - before_keep, search + 1);
    assert_eq!(kept.as_str().len(), count as usize);
    assert_eq!(library::width("a{λ😀}", "a{").unwrap(), 7);
    // Positions are valid in another string at the same boundary.
    assert_eq!(library::cut("{}", "{x}").unwrap(), 1);
    assert_eq!(library::keep("{}", "{x}").unwrap(), "{");
    for (text, other) in [("{}", "abc{"), ("λ}", "a{"), ("}{", "}{")] {
        let (a,b) = (String::from(text), String::from(other));
        let (x,y) = (library::cut(&a,&b).unwrap_err(), library::keep(&a,&b).unwrap_err());
        assert_eq!(x.message(), y.message());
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
        /a0: &'a str, a1: &'a str, a2: &\s*str.*Borrowed<'a,/,
    );
});

test("a loop moves and closes one task in each round beside a recursive call", async () => {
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
    const text = project.files.find(file => file.path === "app/main.rs").text;
    assert.doesNotMatch(text, /task::ready/);
    assert.equal(text.match(/\bstarted\(one\(\)/g)?.length, 2, text);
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
        assert_eq!(library::branch(true).unwrap_err().message(), "after");
        Ok(())
    }).unwrap();
}`,
    );
});

test("a constructor that always fails evaluates unread initializers without partial scalar storage", () => {
    const { project, diagnostic } = emit(`
function checked(n: int32): int32 {
    if (n < 0) throw new Error("negative");
    return n;
}
class Pair {
    a: int32;
    b: int32;
    constructor(n: int32) {
        this.a = checked(n);
        throw new Error("unfinished");
        this.b = n;
    }
}
export function run(n: int32): void { new Pair(n); }
`);
    assert.equal(diagnostic, null);
    const text = project.files.map(file => file.text).join("\n");
    assert.match(text, /\bchecked\(n\)\?/);
    assert.doesNotMatch(text, /let (?:mut )?part\d+: i32/);
});

test("a shared call borrows the current closure without constraining a prior capture", () => {
    const { project, diagnostic } = emit(`
function invoke(k: () => void): void { k(); }
export function run(): int32 {
    let n = 1;
    let k = (): void => { n = 2; };
    k = (): void => {};
    invoke(k);
    return n;
}`);
    assert.equal(diagnostic, null);
    const text = project.files.map(file => file.text).join("\n");
    assert.match(text, /fn invoke\(k: &\s*Function\d+\)/);
    assert.match(text, /_held0: &mut n/);
    assert.match(text, /k\.call_ref\(\)/);
    assert.doesNotMatch(text, /fn call\(&mut self|fn closure_\d+\(environment: &mut/);
    checkClient(project, "assert_eq!(library::run(), 1);");
});

test("an owned input may be refilled with a different source lifetime", () => {
    const { project, diagnostic } = emit(`
class View {
    readonly source: borrow<string, s>;
    constructor(s: string) { this.source = s; }
}
function use(v: owned<View>): void {}
function twice(a: owned<View>, b: owned<View>): void {
    use(move(a));
    a = move(b);
    use(move(a));
}
export function run(s: string, t: string): void {
    twice(new View(s), new View(t));
}`);
    assert.equal(diagnostic, null);
    const text = project.files.map(file => file.text).join("\n");
    assert.match(text, /let mut a: [^;]*View = a;/);
    checkClient(project, 'library::run("first", "second");');
});

test("static text loans and promoted aggregate names survive unrelated constants and authored names", () => {
    for (const prefix of ["", 'const OTHER: string = "other";']) {
        const { project, diagnostic } = emit(`
            import { comptime } from "lang:comptime";
            ${prefix}
            const AGGREGATE: int32 = 2;
            function make(): int32[4] { return [1, 2, 3, 4]; }
            function lend(x: int32[4]): borrow<int32[4], x> { return x; }
            function identity(x: string): borrow<string, x> {return x;}
            export function run(i: uint32): int32 {
                if(identity("alive")!=="alive")return 0;
                if(identity("alive")==="other")return 1;
                if(lend(comptime(make()))[i]!==1)return 3;
                return AGGREGATE;
            }
        `);
        assert.equal(diagnostic, null);
        const text = project.files.find(file => file.path === "app/main.rs").text;
        assert.equal(text.match(/static AGGREGATE_2:/g)?.length, 1);
        assert.equal(text.match(/lend\(&AGGREGATE_2\)/g)?.length, 1);
        assert.equal(text.match(/identity\("alive"\)/g)?.length, 2);
        runClient(
            project,
            "fn main(){assert_eq!(library::run(0).unwrap(),2); assert_eq!(library::run(1).unwrap(),3); assert!(library::run(4).is_err());}",
        );
    }
});

test("type function parameters preserve different nominal heads and captured arguments", async () => {
    const { shared } = await import("../support/adapter.mjs");
    const { readCases } = await shared("read.mjs");
    const cases = [
        "generics/arguments/calls:different-nominal-heads",
        "generics/constructors/abstraction:same-owner-first",
    ];
    const rows = await readCases(cases);
    assert.equal(rows.length, cases.length);
    for (const { name, content } of rows) {
        const { project, diagnostic } = emit(content.source);
        assert.equal(diagnostic, null, name);
        const text = project.files.map(file => file.text).join("\n");
        const classes = name === cases[0] ? ["Tag", "Box", "Wrap"] : ["Use", "Pair"];
        for (const owner of classes) {
            assert.equal(text.match(new RegExp("\\bstruct " + owner + "\\w*\\s*<", "g"))?.length, 1, owner);
        }
        assert.match(text, /trait Family\w*\s*\{[^}]*type Of</);
        assert.match(text, /\b\w+::Of</);
        assert.equal(text.match(name === cases[0] ? /\bfn tag</g : /\bfn apply</g)?.length, 1);
        if (name === cases[1]) {
            assert.match(text, /Pair::<i32, String> \{ marker: PhantomData \}/);
            assert.match(text, /Pair::<String, i32> \{ marker: PhantomData \}/);
        }
        checkClient(project, name === cases[0] ? "assert_eq!(library::run(), 121);" : "assert_eq!(library::run(), 7);");
    }
});

test("one cursor record carries scalar, string, object and union reads", () => {
    const { project, diagnostic } = emit(`
import { Map } from "common:collections";
class Count {
    readonly n: int32;
    constructor(n: int32) { this.n = n; }
}
type Value = Count | string;
function amount(n: int32): int32 { return n; }
export function total(): int32 {
    let numbers = new Map<string, int32>();
    let words = new Map<string, string>();
    let counts = new Map<string, Count>();
    let choices = new Map<string, Value>();
    numbers.set("number", 10);
    words.set("word", "yes");
    counts.set("count", new Count(12));
    choices.set("choice", new Count(19));
    let n: int32 = 0;
    for (const item of numbers) if (item.key === "number") n += amount(item.value);
    for (const item of words) if (item.key === "word" && item.value === "yes") n += 1;
    for (const item of counts) if (item.key === "count") n += item.value.n;
    for (const item of choices) {
        const v: borrow<Value> = item.value;
        if (item.key === "choice" && is<Count>(v)) n += v.n;
    }
    return n;
}`);
    assert.equal(diagnostic, null, JSON.stringify(diagnostic));
    const text = project.files.map(file => file.text).join("\n");
    assert.equal(text.match(/\bstruct Entry\b/g)?.length, 1);
    assert.match(text, /struct Entry<K, V>\s*\{[^}]*key: K,[^}]*value: V/);
    assert.match(text, /Entry<&'\w+ T, &'\w+ U>/);
    assert.match(text, /amount\(\*item\.value\)/);
    runClient(project, "fn main(){assert_eq!(library::total().unwrap(),42);}");
});

test("repeated and compound reads name their field storage and preserve the original loan", () => {
    const { project, diagnostic } = emit(`
type Both<K> = { first: borrow<K>; second: borrow<K> };
type Group<K> = { rows: borrow<K[]> };
class Count {
    readonly n: int32;
    constructor(n: int32) { this.n = n; }
}
function both<K>(value: K): origins<Both<K>, value> {
    return { first: value, second: value };
}
function group<K>(values: K[]): origins<Group<K>, values> { return { rows: values }; }
export function total(): int32 {
    const one = new Count(14);
    const text = "yes";
    const a = both<Count>(one);
    const b = both<string>(text);
    const list: Count[] = [new Count(14)];
    const words: string[] = [text];
    const c = group<Count>(list);
    const d = group<string>(words);
    if (b.first !== d.rows[0] || b.second !== text) return 0;
    return a.first.n + a.second.n + c.rows[0].n;
}`);
    assert.equal(diagnostic, null, JSON.stringify(diagnostic));
    const text = project.files.map(file => file.text).join("\n");
    assert.match(text, /struct \w+<First, Second>\s*\{[^}]*first: First,[^}]*second: Second/);
    assert.match(text, /fn both<'a, T: \?Sized>\(value: &'a T\) -> Both<&'a T, &'a T>/);
    assert.match(text, /struct \w+<Rows>\s*\{[^}]*rows: Rows/);
    runClient(project, "fn main(){assert_eq!(library::total().unwrap(),42);}");
});

test("a native arithmetic operand selects the width through a forwarding call without fixing another input", () => {
    const { project, diagnostic } = emit(`
type Width = uint32 | uint64;
class First {}
class Second {}
function quotient<I extends Width>(n: I): I { return n / 10; }
function via<I extends Width, V>(n: I, keep: V): I { return quotient<I>(n); }
export function correct(): boolean {
    const first = new First();
    const second = new Second();
    return via<uint32,First>(420, first) === 42 && via<uint32,Second>(320, second) === 32
        && via<uint64,First>(50000000000, first) === 5000000000 && via<uint64,Second>(290, second) === 29;
}`);
    assert.equal(diagnostic, null, JSON.stringify(diagnostic));
    const text = project.files.find(file => file.path === "app/main.rs").text;
    assert.equal(text.match(/\bfn via(?:_\d+)?</g)?.length, 1, text);
    assert.equal(text.match(/\bfn quotient(?:_\d+)?</g)?.length, 1, text);
    assert.match(text, /Quotient::divide\(/);
    assert.match(text, /Literal>::literal\(\s*u128::from_be_bytes\(\[(?:0, ){15}10\]\),/);
    const finish = /fn correct\(\) -> Result</.test(text) ? ".unwrap()" : "";
    runClient(project, `fn main(){assert!(library::correct()${finish});}`);
});

for (const [first, second] of [
    ["Plain", "Pair"],
    ["Pair", "Plain"],
]) {
    test(`a marker uses no release bound but its consuming method does, ${first} first`, () => {
        const { project, diagnostic } = emit(`
import { drop } from "lang:classes";
class Leaf { @drop end(this: mut<this>): void {} }
class Single { field: Leaf; constructor() { this.field = new Leaf(); } }
class Pair {
    first: Leaf;
    second: Leaf;
    constructor() { this.first = new Leaf(); this.second = new Leaf(); }
}
class Plain { value: uint32; constructor(n: uint32) { this.value = n; } }
class Mark<T> {
    readonly position: uint32;
    constructor(position: uint32) { this.position = position; }
    dispose(item: owned<T>): void {}
}
export function run(): uint32 {
    const first = new Mark<${first}>(1);
    const second = new Mark<${second}>(2);
    const single = new Mark<Single>(3);
    ${first === "Pair" ? "first" : "second"}.dispose(new Pair());
    single.dispose(new Single());
    return first.position + second.position;
}`);
        assert.equal(diagnostic, null, JSON.stringify(diagnostic));
        const main = project.files.find(file => file.path === "app/main.rs").text;
        assert.match(main, /impl<T> Mark<T> \{[^}]*fn new\(/, main);
        assert.match(
            main,
            /impl<T: (?:tsonic_runtime::)?Release> Mark<T> \{[^}]*fn dispose\([^}]*Release::release\(item\)/,
            main,
        );
        runClient(project, "fn main() { assert_eq!(library::run(), 3); }");
    });
}

test("one native body exchanges a boolean, two integer widths and a pointer", () => {
    const { project, diagnostic } = emit(`
        import { Word, init, store, load, compareExchange, exchange } from "lang:atomic";
        import { Copy, Plain, ThreadBound } from "lang:capabilities";
        import { attr, native } from "lang:attributes";
        attr(native({ category: "handle", identity: true, runtime: "pointer.Pointer", types: [{ storage: "absent", takes: "any" }] }));
        declare class Address<T extends Plain> implements Copy, ThreadBound {}
        function rotate<T extends Copy>(a:T, b:T): origins<T, a | b> {
            const word: Word<T> = init<T>(a);
            store<T, 2>(word, b);
            const next = load<T, 1>(word);
            compareExchange<T, 3, 1>(word, next, a);
            return exchange<T, 0>(word, b);
        }
        export function bit(a:boolean,b:boolean): boolean { return rotate<boolean>(a,b); }
        export function small(a:int8,b:int8): int8 { return rotate<int8>(a,b); }
        export function big(a:uint64,b:uint64): uint64 { return rotate<uint64>(a,b); }
        export function address(a:Address<int32>,b:Address<int32>): Address<int32> {
            return rotate<Address<int32>>(a,b);
        }`);
    assert.equal(diagnostic, null);
    const all = project.files.map(file => file.text).join("\n");
    assert.equal(all.match(/\bfn rotate\w*\s*</g)?.length, 1, all);
    assert.match(all, /\bfn rotate<T:\s*(?:tsonic_runtime::atomic::)?Scalar>/);
    assert.match(all, /::compare_exchange\([^;]*AcqRel,\s*(?:[\w:]*::)?Acquire/);
    assert.match(all, /::store\([^;]*Release/);
    assert.match(all, /::swap\([^;]*Relaxed/);
    assert.doesNotMatch(all, /\bFetchAdd\b/);
    checkClient(
        project,
        `
        assert!(library::bit(true, false));
        assert_eq!(library::small(-3, 7), -3);
        assert_eq!(library::big(u64::MAX, 0), u64::MAX);
        let mut x = 2i32;
        let mut y = 3i32;
        let p = core::ptr::NonNull::from(&mut x);
        let q = core::ptr::NonNull::from(&mut y);
        assert_eq!(library::address(&p, &q), p);
    `,
    );
});

test("a forwarded atomic addition requires the integer operation alone", () => {
    const { project, diagnostic } = emit(`
        import { Word, init, fetchAdd } from "lang:atomic";
        import { Copy } from "lang:capabilities";
        function bump<T extends Copy>(word:Word<T>, delta:T): origins<T, word | delta> { return fetchAdd<T,0>(word, delta); }
        function apply<T extends Copy>(word:Word<T>, delta:T): origins<T, word | delta> { return bump<T>(word, delta); }
        export function added(a:int32,b:int32):int32 {
            const word:Word<int32> = init<int32>(a);
            return apply<int32>(word,b);
        }`);
    assert.equal(diagnostic, null);
    const all = project.files.map(file => file.text).join("\n");
    for (const name of ["apply", "bump"]) {
        assert.match(all, new RegExp("fn " + name + "<T: (?:tsonic_runtime::atomic::)?FetchAdd>"));
    }
    checkClient(project, "assert_eq!(library::added(5, 6), 5);");
});

test("an open ticket copy keeps exactly the retain performed by Arc.clone", () => {
    const { project, diagnostic } = emit(`
        import { Arc, Weak } from "common:arc";
        function duplicate<T>(x: Arc<T>): Arc<T> { return x.clone(); }
        function observe(): Weak<int32> {
            const original = new Arc<int32>(42);
            const copy = duplicate<int32>(original);
            const weak = copy.downgrade();
            if (!original.ptrEq(copy)) throw new Error("lost identity");
            return move(weak);
        }
        export function released(): boolean {
            const weak = observe();
            return weak.upgrade() === null;
        }`);
    assert.equal(diagnostic, null);
    const arc = project.files.find(file => file.path.endsWith("/arc.rs")).text;
    assert.equal(arc.match(/\.strong\.retain\(/g)?.length, 1, arc);
    assert.match(arc, /claim: Clone::clone\(/);
    checkClient(project, "assert!(library::released().unwrap());");
});

test("forwarded declared loans keep their address and optional loans keep their payload", () => {
    const { project, diagnostic } = emit(`
        class Row { id:int32; constructor(id:int32) { this.id=id; } }
        function at<T>(x:T):borrow<T,x> { return x; }
        function forward<T>(x:T):borrow<T,x> { return at<T>(x); }
        function choose<T>(x:T,ok:boolean):borrow<T | null,x> {
            if (ok) return forward<T>(x);
            return null;
        }
        function query<T>(x:T,ok:boolean):borrow<T | null,x> { return choose<T>(x,ok); }
        export function inspect(ok:boolean):int32 {
            const row = new Row(42);
            const value=query<Row>(row,ok);
            if (value===null) return 0;
            return value.id;
        }`);
    assert.equal(diagnostic, null);
    const body = project.files.find(file => file.path === "app/main.rs").text;
    assert.doesNotMatch(body, /&(?:at|forward|choose)\(/);
    assert.doesNotMatch(body, /ReadT|ToOwned/);
    assert.match(body, /Option<&(?:'\w+ )?T>/);
    checkClient(project, "assert_eq!(library::inspect(true),42); assert_eq!(library::inspect(false),0);");
});

test("naming a conditional copy is free while a forwarded copy carries its bound", () => {
    const { project, diagnostic } = emit(`
        import { Copy } from "lang:capabilities";
        class Envelope<T extends Copy> implements Copy {
            slot:T;
            constructor(value:T) { this.slot=value; }
        }
        function inspect<T extends Copy>(value:Envelope<T>):boolean { return true; }
        function duplicate<V extends Copy>(value:V): V { return value; }
        function relay<T extends Copy>(value:Envelope<T>): Envelope<T> {
            return duplicate<Envelope<T>>(value);
        }
        export function testIt():int32 {
            const x = new Envelope<int32>(7);
            return inspect<int32>(x) ? relay<int32>(x).slot : 0;
        }`);
    assert.equal(diagnostic, null);
    const body = project.files.find(file => file.path === "app/main.rs").text;
    assert.match(body, /fn inspect<T>\(/);
    assert.match(body, /fn relay<T: Clone>\(/);
    checkClient(project, "assert_eq!(library::test_it(),7);");
});

test("a stored application of a type function uses its declared constructor parameter", () => {
    const { project, diagnostic } = emit(`
import { typefn } from "lang:comptime";
class First<T> {}
class Second<T> {}
class Holder<F extends typefn<1>, T> {
    value: F<T>;
    constructor(value: owned<F<T>>) { this.value = move(value); }
}
function first(x: Holder<First, int32>): int32 { return 11; }
function second(x: Holder<Second, string>): int32 { return 17; }
export function run(): int32 {
    const a = new Holder<First, int32>(new First<int32>());
    const b = new Holder<Second, string>(new Second<string>());
    return first(a) + second(b);
}`);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.equal(code.match(/struct Holder</g)?.length, 1);
    assert.match(code, /struct Holder<(\w+): [^,>]*Family\w*, (\w+)>[^{]*\{[^}]*value: \1::Of<\2>/);
    checkClient(project, "assert_eq!(library::run(), 28);");
});
