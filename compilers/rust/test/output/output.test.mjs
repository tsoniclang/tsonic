import { runClient } from "../support/build.mjs";
import { emitText } from "./source.mjs";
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

test("ordinary integer addition follows the selected Rust profile", () => {
    const { project, diagnostic } = emit("export function plus(a: int32, b: int32): int32 { return a + b; }");
    assert.equal(diagnostic, null);
    assert.equal(project.manifest.exports[0].name, "plus");
    assert.deepEqual(project.manifest.exports[0].types, ["i32", "i32"]);
    const code = project.files.map(file => file.text).join("\n");
    assert.match(code, /a \+ b/);
    assert.doesNotMatch(code, /wrapping_add/);
});

test("the compiler host mixes both hash words modulo 2^32 in a debug client", () => {
    const source = readFileSync(new URL("../../host/words.ts", import.meta.url), "utf8");
    const { project, diagnostic } = emit(source);
    assert.equal(diagnostic, null);
    checkClient(
        project,
        `
        let mixed = u32::MAX.wrapping_mul(0x9e3779b1) ^ 3u32.wrapping_mul(0x85ebca77);
        assert_eq!(library::hash_pair(u32::MAX, 3), mixed ^ (mixed >> 16));`,
    );
});

test("explicit wrapping addition keeps its meaning in every profile", () => {
    const { project, diagnostic } = emit(
        'import { wrappingAdd as sum } from "lang:arithmetic"; export function plus(a: int32, b: int32): int32 { return sum(a,b); }',
    );
    assert.equal(diagnostic, null);
    assert.ok(project.files.some(file => file.text.includes(".wrapping_add(")));
});

test("a moved task can be awaited", () => {
    const { project, diagnostic } = emit(
        "async function first(): Task<int32> { return 1; } export async function work(): Task<int32> { const t = first(); return await move(t); }",
    );
    assert.equal(diagnostic, null);
    assert.equal(project.manifest.exports[0].waits, true);
});

test("checked operations propagate errors without a source location", () => {
    const { project, diagnostic } = emit("export function div(a: int32, b: int32): int32 { return a / b; }");
    assert.equal(diagnostic, null);
    assert.equal(project.manifest.exports[0].fails, true);
    checkClient(
        project,
        `assert_eq!(library::div(-9, 2)?, -4);
        assert_eq!(library::div(3, 0).unwrap_err().to_string(), "Error: Division by zero");
        assert_eq!(library::div(i32::MIN, -1)?, i32::MIN);`,
    );
});

test("templates count and format parts without treating source braces as syntax", () => {
    const { project, diagnostic } = emit("export function label(n: int32): string { return `{count} ${n}`; }");
    assert.equal(diagnostic, null);
    const code = project.files.map(row => row.text).join("\n");
    assert.match(code, /format_args!/);
    assert.match(code, /let parts = \("\{count\} ", n\);/);
    assert.doesNotMatch(code, /String::from\("\{count\} "\)/);
});

test("list growth, bounds and element reads preserve operation order", () => {
    const { project, diagnostic } = emit(
        "export function last(i: uint32): int32 { let a: int32[] = [1]; a.push(2); return a[i]; }",
    );
    assert.equal(diagnostic, null);
    checkClient(
        project,
        `assert_eq!(library::last(0)?, 1);
        assert_eq!(library::last(1)?, 2);
        assert_eq!(library::last(2).unwrap_err().to_string(), "Error: The index is out of range");`,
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

test("an immediate constructor returns the literal with shorthand fields", () => {
    const text =
        "class Point { x: int32; constructor(x: int32) { this.x = x; } } " +
        "export function value(x: int32): int32 { const p = new Point(x); return p.x; }";
    const { project, diagnostic } = emit(text);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.match(code, /pub struct Point/);
    assert.match(code, /fn new\(x: i32\) -> Point \{\s*Point \{ x \}\s*\}/);
    assert.doesNotMatch(code, /let (?:result|part)(?:_\d+)?:/);
    assert.doesNotMatch(code, /Space::</);
});

test("hook cleanup follows both the normal and error edges", () => {
    const text = `import { drop } from "lang:classes";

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
    assert.match(code, /Err\(ts0_error\) => \{\s*Release::release\([^;]*\);\s*return Err\(ts0_error\)/);
    assert.match(code, /Release::release\([^;]*\);\s*Ok/);
});

test("a single complete leaf hook runs by Drop on both returns", () => {
    const { project, diagnostic } = emit(`import { drop } from "lang:classes";

        class Ticket {
            id: int32;
            constructor(id: int32) { this.id = id; }
            @drop close(this: mut<this>): void { this.id = 0; }
        }
        export function use(d: int32): int32 { const x = new Ticket(6); return x.id / d; }`);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.match(code, /impl Drop for Ticket \{ fn drop\(&mut self\) \{\s*self\.close\(\);/);
    assert.doesNotMatch(code, /Release::release\(/);
});

test("a conditional move leaves only one owner to release", () => {
    const { project, diagnostic } = emit(`import { drop } from "lang:classes";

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
    assert.match(code, /if live \{\s*\{ let _released = ticket\.take\(\)\.unwrap\(\); \};/);
    assert.doesNotMatch(code, /let live_\d+ = live;/);
    checkClient(project, "library::run(true); library::run(false);");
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
    assert.match(code, /(pair_result_name) = [^;]+;[\s\S]*divide[\s\S]*name: \1\b/);
    assert.doesNotMatch(code, /Space::</);
    checkClient(
        project,
        `assert_eq!(library::read(2)?, 5);
        assert_eq!(library::read(0).unwrap_err().to_string(), "Error: Division by zero");`,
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
            finally { log.push(42); }
        }`);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.equal(code.match(/\badd\(/g)?.length, 1);
    checkClient(
        project,
        `let mut log = Vec::new();
        assert_eq!(library::finish(2, &mut log)?, 6);
        assert_eq!(log, [42]);
        assert_eq!(library::finish(0, &mut log).unwrap_err().to_string(), "Error: Division by zero");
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
    assert.match(code, /match _ts0_pending\d+ \{[\s\S]*break 'step/);
    assert.match(code, /match _ts0_pending\d+ \{[\s\S]*break 'outer/);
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
    assert.match(code, /let pair = \[value, 4i32\];/);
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
    assert.match(code, /let Some\((\w+)\) = &x else \{\s*return -1i32;\s*\};\s*\*\1/);
    assert.doesNotMatch(code, /if let None = |\.unwrap\(\)|match &/);
    checkClient(project, "assert_eq!(library::sum(43), 42);");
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
    assert.match(code, /pub enum (?:Int32OrString|StringOrInt32)Loan<'a>/);
    assert.doesNotMatch(code, /Union_\d+|\w+_[a-f\d]{8}\b/);
    assert.match(code, /Int32\(i32\)/);
    assert.match(code, /String\(&'a str\)/);
    assert.match(code, /if let [\w:]+::Int32\((\w+)\) = &x \{\s+return \*\1;/);
    assert.doesNotMatch(code, /unreachable!\(\)|let payload =/);
    assert.match(code, /Loan::Int32\(n\)/);
    assert.doesNotMatch(code, /String::from|\.to_owned\(\)|\.to_string\(\)/);
    checkClient(project, "assert_eq!(library::run(43), 42);");
});

test("widening a nullable union maps every source payload once", () => {
    const { project, diagnostic } = emit(`
        function mixed(n: int32 | null): int32 | string | null { return n; }
        export function run(n: int32): boolean { return mixed(n) !== null; }`);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.match(code, /Some\(int32\) => Some\((?:Int32OrString|StringOrInt32)::Int32\(int32\)\)/);
    assert.match(code, /None => None/);
});

test("remove and swap propagate errors without a site argument", () => {
    const { project, diagnostic } = emit(`
        export function change(n: uint32): int32 {
            let items: int32[] = [1, 2, 3];
            items.insert(0, 0);
            items.swap(0, n);
            return items.remove(n);
        }`);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.match(code, /use tsonic_runtime::list::(?:\{[^}]*\bremove\b[^}]*\}|remove);/);
    assert.match(code, /\bremove\([^,]+, \w+\)\??/);
    assert.doesNotMatch(code, /main\.ts:\d+:\d+/);
    checkClient(
        project,
        `for i in 0..4 { assert_eq!(library::change(i)?, 0); }
        assert_eq!(library::change(4).unwrap_err().to_string(), "Error: The index is out of range");`,
    );
});

test("one split supplies two slice variables", () => {
    const { project, diagnostic } = emit(`
        export function lengths(at: uint32): uint32 {
            const pages: int32[] = [1, 2, 3];
            const [first, last] = pages.split(at);
            return first.len() + last.len();
        }`);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.equal(code.match(/\bsplit\(/g)?.length, 1);
    assert.match(code, /let \(first, last\) = split\(&pages, at\)\?;/);
});

test("a found position is kept and slices the text", () => {
    const { project, diagnostic } = emitText(`
        export function tail(value: string): string {
            const found = value.find("😀");
            if (found === null) return "";
            return value.slice(found);
        }`);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.match(code, /Option<Position>/);
    assert.match(code, /let Some\((\w+)\) = &found else \{[^}]*\};\s*slice\(value, \*\1\)/);
    assert.doesNotMatch(code, /match found \{|slice\(value, &\*/);
    checkClient(
        project,
        `assert_eq!(library::tail("λ😀ok")?.as_str(), "😀ok");
        assert_eq!(library::tail("none")?.as_str(), "");`,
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
    assert.match(code, /pub trait Read/);
    assert.match(code, /impl Read for /);
    assert.match(code, /\.number\(\)/);
    assert.doesNotMatch(code, /Box::new\(/);
});

test("an arrow with a captured scalar is a typed value without an allocation", () => {
    const { project, diagnostic } = emit(`
function apply(f: (x: int32) => int32, x: int32): int32 { return f(x); }
export function add(n: int32, x: int32): int32 {
    const f = (i: int32): int32 => n + i;
    return apply(f, x);
}`);
    assert.equal(diagnostic, null);
    const code = project.files.map(row => row.text).join("\n");
    assert.match(code, /let f = Function\d+::Captures0\(Captures0 \{ field0: n \}\);/);
    assert.match(code, /match self \{\s*Self::Captures0\(environment\) => /);
    assert.doesNotMatch(code, /\bPlain\(/);
    assert.doesNotMatch(code, /Box::new\(|Rc::new\(|dyn /);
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
    assert.equal(code.match(/\(ref (\w+)\) => &\1\.count\b/g)?.length, 2);
});

test("an immediate wait uses the caller frame and propagates the result", () => {
    const { project, diagnostic } = emit(`
        async function first(n: int32): Task<int32> { return n; }
        export async function next(n: int32): Task<int32> { return await first(n); }
    `);
    assert.equal(diagnostic, null);
    assert.equal(project.manifest.exports[0].waits, true);
    const code = project.files.map(row => row.text).join("\n");
    assert.match(code, /let (\w+) = first\(n\);\s*let \w+ = receive!\(\1, /);
    assert.doesNotMatch(code, /Box::pin|task::local\(|\.wait\(\)\.await/);
    checkClient(
        project,
        `assert!(matches!(library::next(37, &library::case_driver::Executor)?.wait().await, tsonic_runtime::task::Delivery::Delivered(37)));`,
    );
});

test("a generator starts on request and advances through the verified end block", () => {
    const { project, diagnostic } = emit(`import { Sequence } from "lang:sequences";

        function* numbers(): Sequence<int32> { yield 3; yield 4; }
        export function sum(): int32 {
            let n: int32 = 0;
            for (const x of numbers()) n += x;
            return n;
        }
    `);
    assert.equal(diagnostic, null);
    const code = project.files.map(row => row.text).join("\n");
    assert.match(code, /\.next\(\) \{\s*Advance::Item\(rest, ts0_item\) => \{/);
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
    const calls = ["started(", "detach(", ".wait()"].map(s => code.indexOf(s));
    assert.ok(
        calls.every((n, i) => n >= 0 && (!i || n > calls[i - 1])),
        code,
    );
    assert.match(code, /start::plain/);
});

test("stacked attributes attach to the next function and quote Rust text", () => {
    const { project, diagnostic } = emit(`import { attr, deprecated, inline } from "lang:attributes";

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
    const source = `import { unsafe } from "lang:unsafe";

        export function read(values: int32[], i: uint32, j: uint32): int32 {
            return unsafe(() => values[i]) + values[j];
        }
    `;
    for (const testBuild of [false, true]) {
        const { project, diagnostic } = emit(source, false, testBuild);
        assert.equal(diagnostic, null);
        const text = project.files.map(file => file.text).join("\n");
        assert.equal(text.match(/\bat\(/g)?.length, testBuild ? 2 : 1);
        assert.doesNotMatch(text, /get_unchecked|mod ts0_index_|unsafe \{/);
        assert.equal(text.match(/ as usize\]/g)?.length ?? 0, testBuild ? 0 : 1);
        assert.doesNotMatch(text, /\.as_(?:mut_)?ptr\(\)\.add/);
        checkClient(
            project,
            `let xs = vec![3, 8];
        assert_eq!(library::read(&xs, 1, 0)?, 11);
        assert_eq!(library::read(&xs, 0, 2).unwrap_err().to_string(), "Error: The index is out of range");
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
    assert.match(root, /first<'a>\(a0: &'a Vec<[^>]+>, a1: &Vec<[^>]+>\)/);
    assert.match(root, /Result<&'a [^,]+, Failure>/);
    assert.match(root, /let result = crate::main::first\(a0, a1\)\?; ::core::result::Result::Ok\(result\)/);
});

test("text extension keeps the suffix ahead of the exclusive reference", () => {
    const { project, diagnostic } = emit(`
        export function grow(s: mut<string>, other: string): void {
            s += other;
        }`);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.match(code, /\bString::push_str\(&mut \*s, other\);/);
    checkClient(
        project,
        `let mut s = String::from("aλ");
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
    const { project, diagnostic } = emit(`import { attr, deprecated } from "lang:attributes";

        attr({ count: deprecated("use size") });
        export function old(count: int32): int32 { return count; }
    `);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.match(code, /\/\/ deprecated "old.count" "use size"/);
    assert.doesNotMatch(code, /#\[deprecated/);
});

test("a recursive optional field uses stable arm storage and iterative release", () => {
    const { project, diagnostic } = emit(`import { reference } from "lang:classes";

        @reference class Node {
            next: Node | null;
            constructor() { this.next = null; }
        }
        export function empty(): void { const value = new Node(); }
    `);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.match(code, /Option<Block</);
    assert.doesNotMatch(code, /unsafe impl Step|release_steps|steps\.visit/);
    assert.match(
        code,
        /impl Drop for Node [^]*?while let Some\(mut node\) = self\.next\.take\(\) \{\s*self\.next = node\.next\.take\(\);/,
    );
    checkClient(project, "library::empty();");
});

test("position comparison orders offsets without consulting either text", () => {
    const { project, diagnostic } = emitText(`import { start } from "common:text";
        export function atStart(a: string, b: string): boolean { return a.start().compare(b.start()) === 0; }
    `);
    assert.equal(diagnostic, null);
    checkClient(
        project,
        `assert!(library::at_start("aλ", "aλ"));
        assert!(library::at_start("a", "b"));`,
    );
});

test("reference comparison uses live object identity", () => {
    const { project, diagnostic } = emit(`import { reference } from "lang:classes";

        @reference class Cell { constructor() {} }
        export function same(left: Cell, right: Cell): boolean { return left === right; }
    `);
    assert.equal(diagnostic, null);
    const body = project.files.find(file => file.path === "app/main.rs").text;
    assert.match(body, /use core::ptr::(?:\{[^}]*\beq\b[^}]*\}|eq);/);
    assert.match(body, /\beq\(left, right\)/);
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
    assert.match(text, /\bx\.value\.number\(\)/);
    assert.doesNotMatch(text, /\(&\*x\.value\)|x\.value\.clone\(\)/);
    checkClient(project, `assert_eq!(library::run(), 7);`);
});

test("the client reads public input rows without looking at generated files", async () => {
    const { invocation } = await import("../support/emission.mjs");
    const project = {
        files: [],
        manifest: { exports: [{ name: "later", symbol: "later", types: ["&'a i32"], waits: true, fails: true }] },
    };
    assert.match(
        invocation(project, { call: "later", with: [7] }),
        /case_driver::finish\(async .*match crate::later\(&7i32\)\?\.wait\(\)\.await/,
    );
});

test("local and field appends reuse the prefix across completion edges", () => {
    const { project, diagnostic } = emit(
        readFileSync(new URL("../../../tests/cost/growth.ts", import.meta.resolve("@tsonic/host/build")), "utf8"),
    );
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.match(code, /String::push_str\(&mut output, piece\);/);
    assert.match(code, /String::push_str\(&mut self\.output, piece\);/);
    assert.doesNotMatch(
        code.slice(code.indexOf("pub fn localText"), code.indexOf("fn put(")),
        /(?:Clone::clone|\.clone\(\))/,
    );
});

test("a later checked operand cannot run before an earlier effect or failure", () => {
    const { project, diagnostic } = emit(`
        function visit(log: mut<int32[]>, position: int32, fail: int32): int32 {
            log.push(position);
            if (position === fail) {
                if (position === 1) throw new Error("first");
                throw new Error("second");
            }
            return position;
        }
        function pair(a: int32, b: int32): int32 { return a * 10 + b; }
        export function order(which: int32, fail: int32, log: mut<int32[]>): int32 {
            if (which === 0) {
                const text = \`\${visit(log, 1, fail)}:\${visit(log, 2, fail) / 1}\`;
                return text === "1:2" ? 12 : 0;
            }
            if (which === 1) return pair(visit(log, 1, fail), visit(log, 2, fail) / 1);
            if (which === 2) {
                const list: int32[] = [visit(log, 1, fail), visit(log, 2, fail) / 1];
                return pair(list[0], list[1]);
            }
            return visit(log, 1, fail) * 10 + visit(log, 2, fail) / 1;
        }`);
    assert.equal(diagnostic, null, JSON.stringify(diagnostic));
    const code = project.files.map(file => file.text).join("\n");
    assert.doesNotMatch(code, /main\.ts:\d+:\d+/);
    checkClient(
        project,
        `
        for which in 0..4 {
            let mut log = Vec::new();
            assert_eq!(library::order(which, 1, &mut log).unwrap_err().to_string(), "Error: first");
            assert_eq!(log, [1]);
            log.clear();
            assert_eq!(library::order(which, 2, &mut log).unwrap_err().to_string(), "Error: second");
            assert_eq!(log, [1, 2]);
            log.clear();
            assert_eq!(library::order(which, 0, &mut log)?, 12);
            assert_eq!(log, [1, 2]);
        }`,
    );
});

test("a named Rust enum and its loan serve nullable and required uses", () => {
    const { project, diagnostic } = emit(`
        class Square { side: int32; constructor(n: int32) { this.side = n; } }
        type Shape = Square | string;
        function optional(x: Shape | null): boolean { return x !== null; }
        function required(x: Shape): boolean { return optional(x); }
        function make(n: int32): Shape { return new Square(n); }
        export function run(n: int32): boolean { return required(make(n)) && !optional(null); }`);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.equal(code.match(/pub enum Shape\b/g)?.length, 1);
    assert.equal(code.match(/pub enum ShapeLoan\b/g)?.length, 1);
    assert.match(code, /Option<ShapeLoan>/);
    assert.match(code, /Shape::Square\(/);
    assert.match(code, /ShapeLoan::Square\(/);
    assert.doesNotMatch(code, /Union_\d+|Nominal_[a-f\d]{8}/);
});

test("an alias names the case and the payload keeps its one generic class", () => {
    const { project, diagnostic } = emit(`
        class Id<T> { value: T; constructor(value: owned<T>) { this.value = move(value); } }
        type SlotId = Id<int32>;
        type Key = SlotId | string;
        function make(n: int32): Key { return new Id<int32>(n); }
        export function run(n: int32): boolean { return is<SlotId>(make(n)); }`);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.match(code, /pub struct Id<T>/);
    assert.match(code, /pub type SlotId = Id<i32>;/);
    assert.match(code, /SlotId\(Id<i32>\)/);
    assert.match(code, /Key::SlotId\(/);
    assert.doesNotMatch(code, /Id_int32|Nominal_[a-f\d]{8}/);
});

test("the Rust type style applies once to a union and its payloads and can be disabled", async () => {
    const { runClient } = await import("../support/build.mjs");
    const api = await import("@tsonic/rust");
    const { sourceProject } = await import("../support/adapter.mjs");
    for (const style of [true, false]) {
        const source = sourceProject(
            false,
            `
            class line_item { n: int32; constructor(n: int32) { this.n = n; } }
            type item_or_text = line_item | string;
            function wrap(n: int32): item_or_text { return new line_item(n); }
            export function run(n: int32): boolean { return is<line_item>(wrap(n)); }`,
        );
        const { assembly, diagnostics } = api.checkSource(source);
        assert.ok(assembly, JSON.stringify(diagnostics));
        const options = api.createOptions();
        if (!style) {
            options.styleNames = false;
        }
        api.programEntries(assembly.program).forEach((_, i) => api.selectEntry(options, i));
        const { project, diagnostic } = api.emitRust(assembly, options);
        assert.equal(diagnostic, null);
        const code = project.files.map(file => file.text).join("\n");
        const item = style ? "LineItem" : "line_item";
        const name = style ? "ItemOrText" : "item_or_text";
        assert.ok(code.includes("enum " + name + " {"), code);
        assert.ok(code.includes(item + "(" + item + ")"), code);
        assert.ok(code.includes(name + "::" + item + "("), code);
        runClient(project, "fn main() { assert!(library::run(42)); }");
    }
});

test("two Rust cases named by the same class use their distinguishing source directory", async () => {
    const api = await import("@tsonic/rust");
    const { sourceProject } = await import("../support/adapter.mjs");
    const source = sourceProject(false);
    for (const folder of ["left", "right"]) {
        api.addModule(
            source,
            "project",
            folder + "/frame.ts",
            Buffer.from("export class Frame { n: int32; constructor(n: int32) { this.n = n; } }"),
        );
    }
    api.addModule(
        source,
        "project",
        "main.ts",
        Buffer.from(`
        import { Frame as First } from "./left/frame";
        import { Frame as Second } from "./right/frame";
        type Either = First | Second;
        function make(n: int32): Either {
            if (n === 0) return new First(n);
            return new Second(n);
        }
        export function run(n: int32): boolean { return is<First>(make(n)); }`),
    );
    api.addRoot(source, "project", "main.ts");
    const { assembly, diagnostics } = api.checkSource(source);
    assert.ok(assembly, JSON.stringify(diagnostics));
    const options = api.createOptions();
    api.programEntries(assembly.program).forEach((_, i) => api.selectEntry(options, i));
    const { project, diagnostic } = api.emitRust(assembly, options);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.match(code, /Either::LeftFrame\(/);
    assert.match(code, /Either::RightFrame\(/);
    assert.doesNotMatch(code, /Either::Frame_\d+/);
});

test("a sole local scope keeps the routine tail and chained alternatives", () => {
    const { project, diagnostic } = emit(`
        export function run(n: int32): int32 {
            {
                const input = n + 1;
                if (input < 0) { return -1; }
                else if (input === 0) { return 0; }
                else { return input; }
            }
        }`);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.match(code, /fn run\([^)]*\) -> i32 \{\s+let input/);
    assert.match(code, /\} else if /);
    checkClient(
        project,
        "assert_eq!(library::run(-2), -1); assert_eq!(library::run(-1), 0); assert_eq!(library::run(5), 6);",
    );
});

test("direct records retain the installation order and earlier reads keep a field home", () => {
    const { project, diagnostic } = emit(`
        function next(n: mut<int32>): int32 { n += 1; return n; }
        class Pair {
            first: int32;
            second: int32;
            constructor(n: mut<int32>) {
                this.second = next(n);
                this.first = next(n);
            }
        }
        class Chain {
            left: int32;
            right: int32;
            constructor(x: int32) {
                this.left = x;
                this.right = this.left;
            }
        }
        export function run(): int32 {
            let n: int32 = 0;
            const pair = new Pair(n);
            const chain = new Chain(pair.first);
            return chain.right * 10 + pair.second;
        }`);
    assert.equal(diagnostic, null, JSON.stringify(diagnostic));
    const code = project.files.find(file => file.path === "app/main.rs").text;
    assert.match(code, /Pair \{\s*second: next\([^)]+\),\s*first: next\([^)]+\)/);
    assert.match(code, /let (left) = x;[\s\S]*let right = \1;/);
    assert.doesNotMatch(code, /let (?:left|right): i32;/);
    checkClient(project, "assert_eq!(library::run(), 21);");
});

test("wrapped conditions preserve short circuits, precedence and the next source position", async () => {
    const { runClient } = await import("../support/build.mjs");
    const { project, diagnostic } = emit(`
        type Visits = { count: int32 };
        function recordCurrentResult(visits: mut<Visits>, answer: boolean): boolean {
            visits.count += 1;
            return answer;
        }
        export function run(first: boolean, second: boolean, third: boolean): int32 {
            let visits: Visits = {count: 0};
            if ((recordCurrentResult(visits, first) || recordCurrentResult(visits, second)
                || recordCurrentResult(visits, third) || recordCurrentResult(visits, first))
                && recordCurrentResult(visits, third) && recordCurrentResult(visits, second)) {
                visits.count += 10;
            }
            const answer = visits.count;
            return answer;
        }
        export function choose(n: int32): int32 {
            switch (n) {
                ${Array.from({ length: 18 }, (_, i) => "case " + (12345670 + i) + ":").join(" ")}
                return 7;
                default: return 3;
            }
        }`);
    assert.equal(diagnostic, null);
    const file = project.files.find(f => f.path === "app/main.rs");
    const lines = file.text.split("\n");
    assert.deepEqual(
        lines.filter(line => line.length > 120),
        [],
    );
    assert.match(file.text, /\n +\|\| record_current_result/);
    assert.match(file.text, /\n +&& record_current_result/);
    assert.match(file.text, /\n +\| 12_?345_?67/);
    const answer = file.authored.find(site => site.word === "answer" && site.declaration);
    assert.match(lines[answer.line - 1], /let answer = /);
    runClient(
        project,
        `fn main() {
        assert_eq!(library::run(true, true, true), 13);
        assert_eq!(library::run(false, true, true), 14);
        assert_eq!(library::run(false, false, true), 5);
        assert_eq!(library::run(false, false, false), 4);
        assert_eq!(library::choose(12345687), 7);
        assert_eq!(library::choose(12345688), 3);
    }`,
    );
});

test("only authored declarations receive the project dead code policy", async () => {
    const { project, diagnostic } = emit(`
        type Invoice = { number:int32, retained:int32 };
        export function read(number:int32):int32 {
            const invoice: Invoice = { number, retained:17 };
            return invoice.number;
        }`);
    assert.equal(diagnostic, null);
    const text = project.files.map(f => f.text).join("\n");
    assert.equal(text.match(/#!\[allow\(dead_code\)\]/g)?.length, 1);
    assert.doesNotMatch(text, /#\[allow\((dead_code|unused_mut|unused_imports|deprecated)\)\]/);
    const file = project.files.find(f => f.text.includes("retained: i32"));
    const field = file.authored.find(site => site.item && site.word === "retained");
    assert.ok(field);
    assert.match(file.text.split("\n")[field.line - 1], /retained: i32/);
    const { runClient } = await import("../support/build.mjs");
    runClient(project, "fn main() { assert_eq!(library::read(7),7); }");
});

test("the crate covers an uncommon public record getter even with ASCII type and function names", () => {
    const { project, diagnostic } = emit(`
export type Row = { 𐐀: int32 };
export type Other = { value: int32 };
export function other(row: Other): int32 { return row.value; }
export function read(row: Row): int32 { return row.𐐀; }`);
    assert.equal(diagnostic, null);
    const root = project.files.find(row => row.path === "lib.rs").text;
    assert.match(root, /#!\[allow\(uncommon_codepoints\)\]/);
    const types = project.files.find(row => row.path === "app/main.rs").text;
    assert.match(types, /#\[allow\(non_snake_case\)\]\s*pub struct Row\b/);
    assert.doesNotMatch(types, /#\[allow\(non_snake_case\)\]\s*pub struct Other\b/);
    assert.match(types, /pub struct Other\b/);
    assert.match(types, /pub fn new\(ts0_field0: i32/);
    assert.match(types, /𐐀: ts0_field0/);
    assert.match(types, /#\[allow\(non_snake_case\)\]\s*pub fn get_𐐀\(/);
    assert.equal(
        project.files
            .map(row => row.text)
            .join("\n")
            .match(/allow\(non_snake_case\)/g)?.length,
        2,
    );
    runClient(project, "fn main() { assert_eq!(library::read(&library::types::Row::new(42)), 42); }");
    const hidden = emit(`
export function read(n: int32): int32 { const row = { 𐐀: n }; return row.𐐀; }`).project;
    assert.match(hidden.files.find(row => row.path === "lib.rs").text, /#!\[allow\(uncommon_codepoints\)\]/);
    const ascii = emit("export function read(n: int32): int32 { const row = { x: n }; return row.x; }").project;
    assert.doesNotMatch(ascii.files.find(row => row.path === "lib.rs").text, /uncommon_codepoints/);
    assert.doesNotMatch(ascii.files.map(row => row.text).join("\n"), /allow\(non_snake_case/);
});

test("preserving authored spelling allows naming lints once at the root", () => {
    const { project, diagnostic } = emit("export function readValue(): int32 { return 1; }", false, false, [], false);
    assert.equal(diagnostic, null);
    const root = project.files.find(file => file.path === "lib.rs").text;
    assert.equal(root.match(/#!\[allow\(non_snake_case, non_camel_case_types, non_upper_case_globals\)\]/g)?.length, 1);
    const body = project.files.find(file => file.path === "app/main.rs").text;
    assert.match(body, /fn readValue\(/);
    assert.doesNotMatch(body, /non_snake_case|non_camel_case_types|non_upper_case_globals/);
});

test("a written class calls its total clone operator through an open receiver", () => {
    const { project, diagnostic } = emit(`
        import { operators } from "lang:arithmetic";
        import { Clone } from "lang:capabilities";
        class Ticket<T> implements Clone {
            stamp: boolean;
            constructor(stamp: boolean) { this.stamp = stamp; }
            [operators.clone](this: Ticket<T>): Ticket<T> { return new Ticket<T>(!this.stamp); }
        }
        function duplicate<T>(ticket: Ticket<T>): Ticket<T> { return ticket.clone(); }
        export function run(): boolean {
            const a = new Ticket<int32>(true);
            const b = new Ticket<string>(false);
            return !duplicate<int32>(a).stamp && duplicate<string>(b).stamp && a.stamp && !b.stamp;
        }`);
    assert.equal(diagnostic, null, JSON.stringify(diagnostic));
    const code = project.files.find(file => file.path === "app/main.rs").text;
    assert.equal(code.match(/fn duplicate\w*</g)?.length, 1);
    checkClient(project, "assert!(library::run());");
});

test("the scalar trait joins failures while a direct total call stays total", () => {
    const { project, diagnostic } = emit(`
        import { base } from "lang:comptime";
        type Key = base<int32 | uint32>;
        function choose(x: int32): boolean { return x < 0; }
        function choose(x: uint32): boolean {
            if (x === 0) throw new Error("zero");
            return x === 2;
        }
        function probe<K extends Key>(x: K): boolean { return choose(base(x)); }
        export function direct(): boolean { return choose(int32(-1)); }
        export function run(n: uint32): boolean {
            return probe<int32>(-1) && probe<uint32>(n);
        }`);
    assert.equal(diagnostic, null, JSON.stringify(diagnostic));
    const code = project.files.map(file => file.text).join("\n");
    assert.equal(code.match(/fn probe\w*</g)?.length, 1);
    assert.match(code, /trait ProbeOperation\b/);
    assert.match(code, /fn direct\(\) -> bool/);
    checkClient(
        project,
        "assert!(library::direct()); assert!(library::run(2).unwrap()); assert!(!library::run(1).unwrap()); assert!(library::run(0).is_err());",
    );
});

test("independent scalar selectors keep a fixed leading input and a permuted forwarding call", () => {
    const { project, diagnostic } = emit(`
        import { base } from "lang:comptime";
        type Key = base<int32 | uint32>;
        function mark(f:boolean,x:int32,y:int32):boolean { return f && x < y; }
        function mark(f:boolean,x:uint32,y:int32):boolean { return f && x === 1 && y === 2; }
        function mark(f:boolean,x:int32,y:uint32):boolean { return !f && x === 1 && y === 2; }
        function mark(f:boolean,x:uint32,y:uint32):boolean { return f && x > y; }
        function visit<K extends Key,L extends Key>(x:K,y:L):boolean { return mark(true,base(x),base(y)); }
        function forward<L extends Key,K extends Key>(y:L,x:K):boolean { return visit<K,L>(x,y); }
        export function run():boolean {
            return forward<int32,int32>(2,1) && forward<int32,uint32>(2,1)
                && !forward<uint32,uint32>(2,1) && !forward<uint32,int32>(2,1);
        }`);
    assert.equal(diagnostic, null, JSON.stringify(diagnostic));
    const code = project.files.map(file => file.text).join("\n");
    assert.equal(code.match(/fn visit\w*</g)?.length, 1);
    assert.equal(code.match(/fn forward\w*</g)?.length, 1);
    checkClient(project, "assert!(library::run());");
});
