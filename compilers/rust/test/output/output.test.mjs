import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
import { emit, checkClient } from "./source.mjs";

test("application root and generated modules have one path each", () => {
    const { project, diagnostic } = emit("export function main(): void {}", true);
    assert.equal(diagnostic, null);
    assert.deepEqual(
        project.manifest.files,
        project.files.map(file => file.path),
    );
    assert.equal(new Set(project.manifest.files).size, project.files.length);
    for (const file of project.files) {
        assert.match(file.path, /\.rs$/);
    }
    const root = project.files.find(file => file.path === "main.rs");
    assert.match(root.text, /tsonic_runtime::start::plain/);
    for (const file of project.files) {
        if (file !== root) {
            assert.ok(root.text.includes(JSON.stringify(file.path)));
        }
    }
});

test("integer arithmetic keeps wrapping semantics in debug builds", () => {
    const { project, diagnostic } = emit("export function plus(a: int32, b: int32): int32 { return a + b; }");
    assert.equal(diagnostic, null);
    assert.equal(project.manifest.exports[0].name, "plus");
    assert.deepEqual(project.manifest.exports[0].types, ["i32", "i32"]);
    assert.ok(project.files.some(file => file.text.includes(".wrapping_add(")));
});

test("a moved task can be awaited", () => {
    const { project, diagnostic } = emit(
        "async function first(): Task<int32> { return 1; } export async function work(): Task<int32> { const t = first(); return await move(t); }",
    );
    assert.equal(diagnostic, null);
    assert.equal(project.manifest.exports[0].waits, true);
});

test("checked operations carry the source and propagate errors", () => {
    const { project, diagnostic } = emit("export function div(a: int32, b: int32): int32 { return checked(a / b); }");
    assert.equal(diagnostic, null);
    assert.equal(project.manifest.exports[0].fails, true);
    checkClient(
        project,
        `assert_eq!(library::div(-9, 2)?, -4);
        for (n,d) in [(3,0), (i32::MIN,-1)] { assert_eq!(library::div(n,d).unwrap_err().place(), "main.ts:1:65"); }`,
    );
});

test("templates count and format parts without treating source braces as syntax", () => {
    const { project, diagnostic } = emit("export function label(n: int32): string { return `{count} ${n}`; }");
    assert.equal(diagnostic, null);
    const code = project.files.map(row => row.text).join("\n");
    assert.match(code, /format_args!/);
    assert.match(code, /literal\("\{count\} "\)/);
});

test("list growth, bounds and element reads preserve operation order", () => {
    const { project, diagnostic } = emit(
        "export function last(i: uint32): int32 { let a: int32[] = [1]; a.add(2); return a[i]; }",
    );
    assert.equal(diagnostic, null);
    checkClient(
        project,
        `assert_eq!(library::last(0)?, 1);
        assert_eq!(library::last(1)?, 2);
        assert_eq!(library::last(2).unwrap_err().place(), "main.ts:1:81");`,
    );
});

test("change through a stored local keeps a mutable reference to the input", () => {
    const { project, diagnostic } = emit("export function set(a: mut<int32>): void { let p: mut<int32> = a; p = 5; }");
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.match(code, /: &mut i32/);
    assert.doesNotMatch(code, /: \*mut i32|&raw|unsafe \{/);
    checkClient(project, "let mut x = 1; library::set(&mut x); assert_eq!(x, 5);");
});

test("constructors initialize storage before moving the result", () => {
    const text =
        "class Point { x: int32; constructor(x: int32) { this.x = x; } } " +
        "export function value(x: int32): int32 { const p = new Point(x); return p.x; }";
    const { project, diagnostic } = emit(text);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.match(code, /pub struct Point/);
    assert.match(code, /part(\d+) = x;[\s\S]*x: part\1\b/);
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
    assert.match(code, /Err\(ts0_error\) => \{\s*tsonic_runtime::Release::release\([^;]*\);\s*return Err\(ts0_error\)/);
    assert.match(code, /tsonic_runtime::Release::release\([^;]*\);\s*return Ok/);
});

test("a single complete leaf hook runs by Drop on both returns", () => {
    const { project, diagnostic } = emit(`
        class Ticket {
            id: int32;
            constructor(id: int32) { this.id = id; }
            @drop close(this: mut<this>): void { this.id = 0; }
        }
        export function use(d: int32): int32 { const x = new Ticket(6); return x.id / d; }`);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.match(code, /impl Drop for Ticket \{ fn drop\(&mut self\) \{\s*[^;]*::close\(self\);/);
    assert.doesNotMatch(code, /Release::release\(/);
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
    assert.match(code, /part(\d+) = [^;]+;[\s\S]*divide[\s\S]*name: part\1\b/);
    assert.doesNotMatch(code, /Space::</);
    checkClient(
        project,
        `assert_eq!(library::read(2)?, 5);
        assert_eq!(library::read(0).unwrap_err().place(), "main.ts:7:30");`,
    );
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
    checkClient(
        project,
        `let mut log = Vec::new();
        assert_eq!(library::finish(2, &mut log)?, 6);
        assert_eq!(log, [42]);
        assert_eq!(library::finish(0, &mut log).unwrap_err().place(), "main.ts:3:26");
        assert_eq!(log, [42,42]);`,
    );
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
    assert.match(code, /match _ts0_route\d+ \{[\s\S]*break 'step/);
    assert.match(code, /match _ts0_route\d+ \{[\s\S]*break 'outer/);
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
    assert.match(code, /\[0i32; 1024\]/);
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
    assert.match(code, /if let None = \w+ \{[\s\S]*\.unwrap\(\)/);
    assert.doesNotMatch(code, /\.is_none\(\)/);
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
    assert.match(code, /Int32_1adaaabc\(i32\)/);
    assert.match(code, /String_1027a409\(tsonic_runtime::Text\)/);
    assert.match(code, /if let [\w:]+::Int32_1adaaabc\(_\) = \w+ \{/);
    assert.match(code, /=> payload/);
});

test("widening a nullable union maps every source payload once", () => {
    const { project, diagnostic } = emit(`
        function mixed(n: int32 | null): int32 | string | null { return n; }
        export function run(n: int32): boolean { return mixed(n) !== null; }`);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.match(code, /Some\(payload\) => Some\(crate::tsonic_types::Union_\d+::Int32_1adaaabc\(payload\)\)/);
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
    assert.match(code, /list::remove\(.*"main.ts:6:20"/);
    checkClient(
        project,
        `for i in 0..4 { assert_eq!(library::change(i)?, 0); }
        assert_eq!(library::change(4).unwrap_err().place(), "main.ts:5:13");`,
    );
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
    assert.match(code, /position::tail\(.*"main.ts:5:20"/);
    checkClient(
        project,
        `assert_eq!(library::tail(&Text::literal("λ😀ok"))?.as_str(), "😀ok");
        assert_eq!(library::tail(&Text::literal("none"))?.as_str(), "");`,
    );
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

test("a nonescaping scalar read uses the same typed capture as a stored arrow", () => {
    const { project, diagnostic } = emit(`
function apply(f: (x: int32) => int32, x: int32): int32 { return f(x); }
export function add(n: int32, x: int32): int32 {
    const f = (i: int32): int32 => n + i;
    return apply(f, x);
}`);
    assert.equal(diagnostic, null);
    const code = project.files.map(row => row.text).join("\n");
    assert.match(
        code,
        /Function_\d+::new\(\{ let environment = Captures_\d+ .*move \|a0\| closure_\d+\(&environment, a0\)/,
    );
    assert.match(code, /TryRelease::try_release\(f\)/);
    assert.doesNotMatch(code, /Space::<Captures_|function::end::<Captures_/);
});

test("a list rest takes the old buffer after a bounded drain", () => {
    const { project, diagnostic } = emit(`
export function rest(values: owned<int32[]>): int32[] {
    const [first, , ...tail] = move(values);
    return move(tail);
}`);
    assert.equal(diagnostic, null);
    const code = project.files.map(row => row.text).join("\n");
    assert.match(code, /ts0_source\.drain\(\.\.ts0_source\.len\(\)\.min\(2\)\)/);
    assert.doesNotMatch(code, /remove\(0\)/);
});

test("a common field uses the position in each concrete arm", () => {
    const { project, diagnostic } = emit(`
type A = { count: int32, label: string };
type B = { active: boolean, count: int32 };
export function size(row: A | B): int32 { return row.count; }`);
    assert.equal(diagnostic, null);
    const code = project.files.map(row => row.text).join("\n");
    assert.equal(code.match(/=> &raw const \(\*payload\.as_ptr\(\)\)\.count\b/g)?.length, 2);
});

test("an immediate wait uses the caller frame and propagates the result", () => {
    const { project, diagnostic } = emit(`
        async function first(n: int32): Task<int32> { return n; }
        export async function next(n: int32): Task<int32> { return await first(n); }
    `);
    assert.equal(diagnostic, null);
    assert.equal(project.manifest.exports[0].waits, true);
    const code = project.files.map(row => row.text).join("\n");
    assert.match(code, /::first\([^)]*\)\.await/);
    assert.doesNotMatch(code, /Box::pin|task::local\(|\.wait\(\)\.await/);
    checkClient(
        project,
        `assert!(matches!(library::next(37)?.wait().await, tsonic_runtime::task::Delivery::Delivered(37)));`,
    );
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
    assert.match(code, /sequence::relay\(&mut \w+, &mut \|ts0_item\|/);
    checkClient(project, `assert_eq!(library::sum()?, 7);`);
});

test("a named task starts before its wait and a detached task stays on the entry loop", () => {
    const { project, diagnostic } = emit(
        `
        async function worker(): Task<void> {}
        export async function main(): Task<void> {
            const work = worker();
            worker();
            await move(work);
        }
    `,
        true,
    );
    assert.equal(diagnostic, null);
    const code = project.files.map(row => row.text).join("\n");
    const calls = ["task::local(", "task::begin(", ".background(", ".wait().await"].map(s => code.indexOf(s));
    assert.ok(
        calls.every((n, i) => n >= 0 && (!i || n > calls[i - 1])),
        code,
    );
    assert.match(code, /start::run_task/);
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
    checkClient(
        project,
        `let flags = Text::literal("");
        let input = Text::literal("aaa");
        assert!(library::has(&Text::literal("^a+$"), &flags, &input)?);
        assert_eq!(library::has(&Text::literal("["), &flags, &input).unwrap_err().place(), "main.ts:3:20");`,
    );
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
    const { project, diagnostic } = emit(
        'attr(cname("times_two")); export function twice(n: int32): int32 { return n + n; }',
    );
    assert.equal(diagnostic, null);
    assert.match(
        project.files.map(file => file.text).join("\n"),
        /#\[unsafe\(export_name = "times_two"\)\]\s*pub extern "C" fn/,
    );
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
        assert.equal(text.match(/slice::check\(/g)?.length, testBuild ? 2 : 1);
        assert.equal(text.match(/mod ts0_index_/g)?.length ?? 0, testBuild ? 0 : 1);
        assert.equal(text.match(/get_unchecked\(at\)/g)?.length ?? 0, testBuild ? 0 : 1);
        assert.equal(
            text.match(/SAFETY: source guarantees at < xs\.len\(\) at "main\.ts:3:/g)?.length ?? 0,
            testBuild ? 0 : 1,
        );
        assert.equal(text.match(/ as usize\]/g)?.length, testBuild ? 2 : 1);
        assert.doesNotMatch(text, /\.as_(?:mut_)?ptr\(\)\.add/);
        checkClient(
            project,
            `let xs = vec![3, 8];
        assert_eq!(library::read(&xs, 1, 0)?, 11);
        assert_eq!(library::read(&xs, 0, 2).unwrap_err().place(), "main.ts:3:46");
        ${testBuild ? "assert!(library::read(&xs, 2, 0).is_err());" : ""}`,
        );
    }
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
    assert.match(code, /Clone::clone[\s\S]*let \(prefix, suffix\)[\s\S]*words::extend/);
    checkClient(
        project,
        `let mut s = Text::from("aλ");
        let old = s.clone();
        library::grow(&mut s, &old);
        assert_eq!(s.as_str(), "aλaλ");
        assert_eq!(old.as_str(), "aλ");`,
    );
});

test("a copied prefix and one element reuse the destination list", () => {
    const { project, diagnostic } = emit(`
        export function append(n: int32): int32[] {
            let items: int32[] = [1];
            items = [...items, n];
            return move(items);
        }`);
    assert.equal(diagnostic, null);
    checkClient(project, `assert_eq!(library::append(7), [1, 7]);`);
    assert.doesNotMatch(project.files.map(f => f.text).join("\n"), /list::spread/);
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
    assert.doesNotMatch(code, /unsafe impl tsonic_runtime::Step|release_steps|steps\.visit/);
    assert.match(code, /self = match self\.next \{ Some\(next\) => next\.into_inner\(\), None => break/);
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
    assert.match(text, /\(&\(\*\(\*x\)\.value\)\)\.call_0\(/);
    checkClient(project, `assert_eq!(library::run()?, 7);`);
});

test("the client reads public input rows without looking at generated files", async () => {
    const { invocation } = await import("../support/emission.mjs");
    const project = {
        files: [],
        manifest: { exports: [{ name: "later", symbol: "later", types: ["&'a i32"], waits: true, fails: true }] },
    };
    assert.match(
        invocation(project, { call: "later", with: [7] }),
        /start::finish\(async .*match crate::later\(&7i32\)\?\.wait\(\)\.await/,
    );
});

test("local and field appends reuse the prefix across completion edges", () => {
    const { project, diagnostic } = emit(
        readFileSync(new URL("../../../tests/cost/growth.ts", import.meta.resolve("@tsonic/host/build")), "utf8"),
    );
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.equal(code.match(/words::extend\(/g)?.length, 2);
    assert.equal(code.match(/Clone::clone/g)?.length, 2); // One required claim of each suffix.
    assert.doesNotMatch(code, /tsonic_runtime::template/);
});
