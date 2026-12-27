import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
import { emit } from "./source.mjs";

test("application root and generated modules have one path each", () => {
    const { project, diagnostic } = emit("export function main(): void {}", true);
    assert.equal(diagnostic, null);
    assert.deepEqual(project.manifest.files, project.files.map(file => file.path));
    assert.equal(new Set(project.manifest.files).size, project.files.length);
    for (const file of project.files) assert.match(file.path, /\.rs$/);
    const root = project.files.find(file => file.path === "main.rs");
    assert.match(root.text, /tsonic_runtime::start::plain/);
    for (const file of project.files) if (file !== root) assert.ok(root.text.includes(JSON.stringify(file.path)));
});

test("integer arithmetic keeps wrapping semantics in debug builds", () => {
    const { project, diagnostic } = emit("export function plus(a: int32, b: int32): int32 { return a + b; }");
    assert.equal(diagnostic, null);
    assert.equal(project.manifest.exports[0].name, "plus");
    assert.deepEqual(project.manifest.exports[0].types, ["i32", "i32"]);
    assert.ok(project.files.some(file => file.text.includes(".wrapping_add(")));
});

test("a moved task can be awaited", () => {
    const { project, diagnostic } = emit("async function first(): Task<int32> { return 1; } export async function work(): Task<int32> { const t = first(); return await move(t); }");
    assert.equal(diagnostic, null);
    assert.equal(project.manifest.exports[0].waits, true);
});

test("checked operations carry the source and propagate errors", () => {
    const { project, diagnostic } = emit("export function div(a: int32, b: int32): int32 { return checked(a / b); }");
    assert.equal(diagnostic, null);
    assert.equal(project.manifest.exports[0].fails, true);
    const code = project.files.map(row => row.text).join("\n");
    assert.match(code, /divide::<true>\(.*main\.ts:1:\d+"\)\?/);
});

test("templates count and format parts without treating source braces as syntax", () => {
    const { project, diagnostic } = emit('export function label(n: int32): string { return `{count} ${n}`; }');
    assert.equal(diagnostic, null);
    const code = project.files.map(row => row.text).join("\n");
    assert.match(code, /format_args!/);
    assert.match(code, /literal\("\{count\} "\)/);
});

test("list growth, bounds and element reads preserve operation order", () => {
    const { project, diagnostic } = emit("export function last(i: uint32): int32 { let a: int32[] = [1]; a.add(2); return a[i]; }");
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    const order = ["vec![", "list::add(", "list::length(", "let Some(element", ").get(", "fault::bounds("].map(term => code.indexOf(term));
    assert.ok(order.every((offset, i) => offset >= 0 && (!i || order[i - 1] < offset)), code);
});

test("change through a local raw loan keeps references at the input boundary", () => {
    const { project, diagnostic } = emit("export function set(a: mut<int32>): void { let p: mut<int32> = a; p = 5; }");
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.match(code, /: &mut i32/);
    assert.match(code, /: \*mut i32/);
});

test("constructors initialize storage before moving the result", () => {
    const text = "class Point { x: int32; constructor(x: int32) { this.x = x; } } " +
        "export function value(x: int32): int32 { const p = new Point(x); return p.x; }";
    const { project, diagnostic } = emit(text);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.match(code, /pub struct T\d+/);
    assert.match(code, /part(\d+) = _v\d+;[\s\S]*field0: part\1\b/);
    assert.doesNotMatch(code, /Space::</);
});

test("hook cleanup follows both the normal and error edges", () => {
    const text = `
        class Log {
            n: mut<int32>;
            constructor(n: mut<int32>) { this.n = n; }
            @drop close(this: mut<this>): void { this.n += 1; }
        }
        export function use(n: mut<int32>, divisor: int32): int32 {
            const owner = new Log(n);
            return 6 / divisor;
        }`;
    const { project, diagnostic } = emit(text);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.match(code, /fn release\(mut self\)/);
    assert.match(code, /Err\(error\) => \{\s*tsonic_runtime::Release::release\([^;]*\);\s*return Err\(error\)/);
    assert.match(code, /tsonic_runtime::Release::release\([^;]*\);\s*return Ok/);
});

test("a conditional move leaves only one owner to release", () => {
    const { project, diagnostic } = emit(`
        class Ticket {
            id: int32;
            constructor(id: int32) { this.id = id; }
            @drop close(this: mut<this>): void { this.id = 0; }
        }
        function consume(value: owned<Ticket>): void {}
        export function run(pass: boolean): void {
            const ticket = new Ticket(3);
            if (pass) consume(move(ticket));
        }`);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.match(code, /if \w*live\w* \{[\s\S]*?Release::release\([^;]*\.read\(\)/);
    assert.match(code, /\.write\(/);
});

test("failed construction releases only initialized fields", () => {
    const { project, diagnostic } = emit(`
        class Pair {
            name: string;
            value: int32;
            constructor(name: string, divisor: int32) {
                this.name = name;
                this.value = 10 / divisor;
            }
        }
        export function read(divisor: int32): int32 {
            const pair = new Pair("ten", divisor);
            return pair.value;
        }`);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.match(code, /let mut part(\d+): tsonic_runtime::Text;[\s\S]*part\1 = [^;]+;[\s\S]*divide[^;]+\?;[\s\S]*field0: part\1\b/);
    assert.doesNotMatch(code, /Space::</);
});

test("a handler consumes failures of calls and throws, with rethrow to the outer handler", () => {
    const { project, diagnostic } = emit(`
        function divide(n: int32): int32 { return 12 / n; }
        export function recover(n: int32): int32 {
            try {
                try { return divide(n); }
                catch (inner) { throw new Error("again"); }
            } catch (outer) { return 0; }
        }`);
    assert.equal(diagnostic, null);
    assert.equal(project.manifest.exports[0].fails, false);
    const code = project.files.map(file => file.text).join("\n");
    const targets = [...code.matchAll(/break 'catch(\d+) /g)].map(match => match[1]);
    assert.equal(new Set(targets).size, 2);
});

test("a finalizer runs once before returning or propagating an error", () => {
    const { project, diagnostic } = emit(`
        export function finish(n: int32, log: mut<int32[]>): int32 {
            try { return 12 / n; }
            finally { log.add(42); }
        }`);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.equal(code.match(/tsonic_runtime::list::add\(/g)?.length, 1);
    assert.match(code, /break 'finish\d+ \d+u32/);
    assert.match(code, /pending\d+ = Some\(error\)/);
    assert.match(code, /match route\d+ \{/);
});

test("a finalizer intercepts loop exits before the step", () => {
    const { project, diagnostic } = emit(`
        export function count(n: int32): int32 {
            let result = 0;
            for (let i = 0; i < n; i += 1) {
                try { if (i === 1) continue; if (i === 3) break; }
                finally { result += 1; }
            }
            return result;
        }`);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.match(code, /match route\d+ \{[\s\S]*break 'step/);
    assert.match(code, /match route\d+ \{[\s\S]*break 'outer/);
});

test("fixed literals and zero fill preserve the extent without a Vec", () => {
    const { project, diagnostic } = emit(`
        export function sum(value: int32): int32 {
            const pair: int32[2] = [value, 4];
            let output = new int32[1024]();
            output[3] = pair[0] + pair[1];
            return output[3];
        }`);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.match(code, /\[i32; 2\]/);
    assert.match(code, /\[i32; 1024\]/);
    assert.match(code, /\[\(0u64 as i32\); 1024\]/);
    assert.doesNotMatch(code, /Vec<|vec!\[/);
});

test("nullable scalars use Option and test the discriminant before projection", () => {
    const { project, diagnostic } = emit(`
        function read(x: int32 | null): int32 {
            if (x === null) return -1;
            return x;
        }
        export function sum(n: int32): int32 {
            return read(n) + read(null);
        }`);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.match(code, /Option<i32>/);
    assert.match(code, /\.is_(none|some)\(\)/);
    assert.match(code, /\.is_(none|some)\(\)[\s\S]*\.unwrap\(\)/);
});

test("a tagged scalar and text union has named Rust payloads", () => {
    const { project, diagnostic } = emit(`
        function value(x: int32 | string): int32 {
            if (is<int32>(x)) return x;
            return -1;
        }
        export function run(n: int32): int32 { return value(n) + value("empty"); }`);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.match(code, /pub enum Union_\d+/);
    assert.match(code, /Arm\d+\(i32\)/);
    assert.match(code, /Arm\d+\(tsonic_runtime::Text\)/);
    assert.match(code, /matches!\(/);
    assert.match(code, /=> payload/);
});

test("widening a nullable union maps every source payload once", () => {
    const { project, diagnostic } = emit(`
        function mixed(n: int32 | null): int32 | string | null { return n; }
        export function run(n: int32): boolean { return mixed(n) !== null; }`);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.match(code, /Some\(payload\) => Some\(crate::tsonic_types::Union_\d+::Arm\d+\(payload\)\)/);
    assert.match(code, /None => None/);
});

test("remove and exchange pass their call sites and propagate errors", () => {
    const { project, diagnostic } = emit(`
        export function change(n: uint32): int32 {
            let items: int32[] = [1, 2, 3];
            items.insert(0, 0);
            items.exchange(0, n);
            return items.remove(n);
        }`);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.match(code, /list::insert\(/);
    assert.match(code, /list::exchange\(.*"main.ts:\d+:\d+"\)\?/);
    assert.match(code, /list::remove\(.*"main.ts:\d+:\d+"\)\?/);
});

test("one split supplies two slice variables", () => {
    const { project, diagnostic } = emit(`
        export function lengths(at: uint32): uint32 {
            const pages: int32[] = [1, 2, 3];
            const [first, last] = pages.split(at);
            return first.count + last.count;
        }`);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.equal(code.match(/slice::split\(/g)?.length, 1);
    assert.match(code, /\*const \[i32\]/);
});

test("positions are retained and text slicing passes the source location", () => {
    const { project, diagnostic } = emit(`
        export function tail(value: string): string {
            const found = value.find("😀");
            if (found === null) return "";
            return value.slice(found);
        }`);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.match(code, /Option<tsonic_runtime::Position>/);
    assert.match(code, /position::find\(/);
    assert.match(code, /position::tail\(.*"main.ts:\d+:\d+"\)\?/);
});

test("a borrowed interface dispatches through its delivery without boxing the receiver", () => {
    const { project, diagnostic } = emit(`
interface Read { number(): int32; }
class Value implements Read {
    n: int32;
    constructor(n: int32) { this.n = n; }
    number(): int32 { return this.n; }
}
function use(value: Read): int32 { return value.number(); }
export function next(n: int32): int32 { return use(new Value(n)); }`);
    assert.equal(diagnostic, null);
    const code = project.files.map(row => row.text).join("\n");
    assert.match(code, /pub trait View_\d+/);
    assert.match(code, /impl View_\d+ for /);
    assert.match(code, /\.call_0\(\)/);
    assert.doesNotMatch(code, /Box::new\(/);
});

test("a nonescaping arrow passes its captured value through frame storage", () => {
    const { project, diagnostic } = emit(`
function apply(f: (x: int32) => int32, x: int32): int32 { return f(x); }
export function add(n: int32, x: int32): int32 {
    const f = (i: int32): int32 => n + i;
    return apply(f, x);
}`);
    assert.equal(diagnostic, null);
    const code = project.files.map(row => row.text).join("\n");
    assert.match(code, /Space::<Captures_/);
    assert.match(code, /function::end::<Captures_/);
});

test("a list rest takes the old buffer after a bounded drain", () => {
    const { project, diagnostic } = emit(`
export function rest(values: owned<int32[]>): int32[] {
    const [first, , ...tail] = move(values);
    return move(tail);
}`);
    assert.equal(diagnostic, null);
    const code = project.files.map(row => row.text).join("\n");
    assert.match(code, /source\.drain\(\.\.source\.len\(\)\.min\(2\)\)/);
    assert.doesNotMatch(code, /remove\(0\)/);
});

test("a common field uses the position in each concrete arm", () => {
    const { project, diagnostic } = emit(`
type A = { count: int32, label: string };
type B = { active: boolean, count: int32 };
export function size(row: A | B): int32 { return row.count; }`);
    assert.equal(diagnostic, null);
    const code = project.files.map(row => row.text).join("\n");
    for (const field of ["field0", "field1"]) {
        assert.ok(code.includes("=> &raw const (*payload.as_ptr())." + field));
    }
});

test("an immediate wait uses the caller frame and propagates the result", () => {
    const { project, diagnostic } = emit(`
        async function first(n: int32): Task<int32> { return n; }
        export async function next(n: int32): Promise<int32> { return await first(n); }
    `);
    assert.equal(diagnostic, null);
    assert.equal(project.manifest.exports[0].waits, true);
    const code = project.files.map(row => row.text).join("\n");
    assert.match(code, /pub async fn /);
    assert.match(code, /match _v\d+\.await \{ Ok\(value\) => value, Err\(error\) =>/);
    assert.doesNotMatch(code, /Box::pin/);
});

test("a generator starts on request and advances through the verified end block", () => {
    const { project, diagnostic } = emit(`
        function* numbers(): Sequence<int32> { yield 3; yield 4; }
        export function sum(): int32 {
            let n: int32 = 0;
            for (const x of numbers()) n += x;
            return n;
        }
    `);
    assert.equal(diagnostic, null);
    const code = project.files.map(row => row.text).join("\n");
    assert.match(code, /sequence::sequence\(move \|items\| async move/);
    assert.match(code, /items\.check\(\)/);
    assert.match(code, /items\.give\(.*\)\.await/);
    assert.match(code, /\.next\(\).*Ok\(None\)/);
});

test("a named task starts before its wait and a detached task stays on the entry loop", () => {
    const { project, diagnostic } = emit(`
        async function worker(): Task<void> {}
        export async function main(): Task<void> {
            const work = worker();
            worker();
            await move(work);
        }
    `, true);
    assert.equal(diagnostic, null);
    const code = project.files.map(row => row.text).join("\n");
    assert.match(code, /start::run_task/);
    assert.match(code, /task::begin\(/);
    assert.match(code, /\.background\(/);
    assert.match(code, /\.wait\(\)\.await/);
});

test("two uses of a checked pattern share one lazy table", () => {
    const { project, diagnostic } = emit(`
        export function has(a: string, b: string): boolean {
            return /(?<word>[a-z]+)/m.test(a) || /(?<word>[a-z]+)/m.test(b);
        }
    `);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.equal(code.match(/static PATTERN_/g)?.length, 1);
    assert.equal(code.match(/pattern::test\(/g)?.length, 2);
});

test("case-insensitive literal keeps the folding flag", () => {
    const { project, diagnostic } = emit("export function has(a: string): boolean { return /k/i.test(a); }");
    assert.equal(diagnostic, null);
    assert.match(project.files.map(file => file.text).join("\n"), /literal\("k", false, false, true\)/);
});

test("runtime pattern construction calls the staged shared reader", () => {
    const { project, diagnostic } = emit(`
        export function has(source: string, flags: string, value: string): boolean {
            return new RegExp(source, flags).test(value);
        }
    `);
    assert.equal(diagnostic, null);
    assert.match(project.files.map(file => file.text).join("\n"), /tsonic_runtime::create_pattern\(.*main\.ts:\d+:\d+"\)\?/);
});

test("stacked attributes attach to the next function and quote Rust text", () => {
    const { project, diagnostic } = emit(`
        attr(inline);
        // The declaration still follows the attribute.
        attr(deprecated("use next"));
        export function work(n: int32): int32 { return n; }
    `);
    assert.equal(diagnostic, null);
    const text = project.files.map(file => file.text).join("\n");
    assert.match(text, /#\[inline\]\s*#\[deprecated\(note = "use next"\)\]\s*pub fn/);
    assert.doesNotMatch(text, /attr\(/);
});

test("cname checks the ABI and attaches a symbol on the declaration", () => {
    const { project, diagnostic } = emit('attr(cname("times_two")); export function twice(n: int32): int32 { return n + n; }');
    assert.equal(diagnostic, null);
    assert.match(project.files.map(file => file.text).join("\n"), /#\[unsafe\(export_name = "times_two"\)\]\s*pub extern "C" fn/);
    const bad = emit('attr(cname("text_id")); export function label(s: string): string { return s; }');
    assert.equal(bad.project, null);
    assert.equal(bad.diagnostic.code, "RUST_ATTRIBUTE");
    assert.equal(bad.diagnostic.site.source, "main.ts");
});

test("only the acknowledged subscript loses its check, and only outside test mode", () => {
    const source = `
        export function read(values: int32[], i: uint32, j: uint32): int32 {
            return unsafe(() => values[i]) + values[j];
        }
    `;
    for (const testBuild of [false, true]) {
        const { project, diagnostic } = emit(source, false, testBuild);
        assert.equal(diagnostic, null);
        const text = project.files.map(file => file.text).join("\n");
        assert.equal(text.match(/\.get\(/g)?.length, testBuild ? 2 : 1);
        assert.equal(text.match(/\.as_ptr\(\)\.add\(/g)?.length ?? 0, testBuild ? 0 : 1);
    }
});

// A failed release must branch to the active handler before the error is moved out.
test("the error from releasing an unawaited task enters its catch", () => {
    const { project, diagnostic } = emit(`
        async function bad(): Task<void> { throw new Error("release"); }
        export function main(): void {
            try {
                const task = bad();
            } catch (e) {
                throw move(e);
            }
        }`, true);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.match(code, /TryRelease::try_release\(/);
    assert.match(code, /if cleanup\.is_err\(\)[\s\S]*break 'catch/);
});

test("a public loan binds only the provider named in its result", () => {
    const { project, diagnostic } = emit(`
        export function first(rows: string[], other: string[]): borrow<string, rows> {
            return rows[0];
        }`);
    assert.equal(diagnostic, null);
    const root = project.files.find(file => file.path === "lib.rs").text;
    assert.match(root, /first<'a>\(a0: &'a Vec<[^>]+>, a1: & Vec<[^>]+>\)/);
    assert.match(root, /Result<&'a [^,]+, tsonic_runtime::Failure>/);
    assert.match(root, /unsafe \{ crate::[^ ]+\(a0, a1\) \}\?; ::core::result::Result::Ok\(unsafe \{ &\*result \}\)/);
});

test("text extension keeps the suffix ahead of the exclusive reference", () => {
    const { project, diagnostic } = emit(`
        export function grow(s: mut<string>, other: string): void {
            s += other;
        }`);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.match(code, /words::extend\([^;]*, \(unsafe \{ &mut /);
});

test("a copied prefix and one element reuse the destination list", () => {
    const { project, diagnostic } = emit(`
        export function append(n: int32): int32[] {
            let items: int32[] = [1];
            items = [...items, n];
            return move(items);
        }`);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.match(code, /list::extend_one/);
});

test("parameter deprecation stays local to the named parameter", () => {
    const { project, diagnostic } = emit(`
        attr({ count: deprecated("use size") });
        export function old(count: int32): int32 { return count; }
    `);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.match(code, /\/\/ deprecated "old.count" "use size"/);
    assert.doesNotMatch(code, /#\[deprecated/);
});

test("a recursive optional field uses stable arm storage and iterative release", () => {
    const { project, diagnostic } = emit(`
        @reference class Node {
            next: Node | null;
            constructor() { this.next = null; }
        }
        export function empty(): void { const value = new Node(); }
    `);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.match(code, /Option<tsonic_runtime::Block</);
    assert.match(code, /unsafe impl tsonic_runtime::Step/);
    assert.match(code, /steps\.visit\(&raw mut \(\*at\)\.field0\)/);
});

test("position equality checks that both texts are equal", () => {
    const { project, diagnostic } = emit(`
        export function atStart(a: string, b: string): boolean { return a.start === b.start; }
    `);
    assert.equal(diagnostic, null);
    assert.match(project.files.map(file => file.text).join("\n"), /position::equal\(/);
});

test("reference comparison uses live object identity", () => {
    const { project, diagnostic } = emit(`
        @reference class Cell { constructor() {} }
        export function same(left: Cell, right: Cell): boolean { return left === right; }
    `);
    assert.equal(diagnostic, null);
    assert.match(project.files.map(file => file.text).join("\n"), /core::ptr::eq\(/);
});

test("unknown number width and a present absent value", () => {
    const { project, diagnostic } = emit(`
        export function recover(x: uint64): float64 | null {
            return Unknown.from(x).asNumber<float64>();
        }
        export function empty(): boolean { return Unknown.from(null).isAbsent(); }
    `);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.match(code, /Unknown::number::<f64>/);
    assert.match(code, /Unknown::absent\(\)/);
});

test("a read of an interface field borrows the object inside its box", () => {
    const { project, diagnostic } = emit(`
interface Read { number(): int32; }
class Value implements Read { number(): int32 { return 7; } }
class Holder {
    value: Read;
    constructor(value: owned<Read>) { this.value = move(value); }
}
function use(x: Holder): int32 { return x.value.number(); }
export function run(): int32 { return use(new Holder(new Value())); }`);
    assert.equal(diagnostic, null);
    const text = project.files.map(file => file.text).join("\n");
    assert.match(text, / = &\(\*\(\*_v\d+\)\.field0\);/);
    assert.match(text, /\.call_0\(/);
});

test("acknowledged writes to lists, arrays and slices keep their address and restore checks under --test", () => {
    for (const type of ["int32[]", "int32[4]", "Slice<int32>"]) {
        const source = `export function set(a: mut<${type}>, i: uint32): void {
            unsafe(() => (a[i] = 3));
        }`;
        for (const mode of [false, true]) {
            const { project, diagnostic } = emit(source, false, mode);
            assert.equal(diagnostic, null);
            const text = project.files.map(file => file.text).join("\n");
            assert.equal(text.match(/\.get_mut\(/g)?.length ?? 0, Number(mode));
            if (mode) assert.doesNotMatch(text, /\.add\(/);
            else if (type === "int32[]") assert.match(text, /\.as_mut_ptr\(\)\.add\(/);
            else assert.match(text, /&raw mut .*\.cast::<i32>\(\)\.add\(/);
        }
    }
});

test("the client reads public input rows without looking at generated files", async () => {
    const { invocation } = await import("../support/emission.mjs");
    const project = { files: [], manifest: { exports: [
        { name: "later", symbol: "later", types: ["&'a i32"], waits: true, fails: true },
    ] } };
    assert.match(invocation(project, { call: "later", with: [7] }),
        /start::finish\(async .*match crate::later\(&7i32\)\?\.wait\(\)\.await/);
});

test("local and field appends reuse the prefix across completion edges", () => {
    const { project, diagnostic } = emit(readFileSync(new URL("../cost/growth/main.ts", import.meta.url), "utf8"));
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.equal(code.match(/words::extend\(/g)?.length, 2);
    assert.doesNotMatch(code, /Clone::clone|tsonic_runtime::template/);
});
