import assert from "node:assert/strict";
import test from "node:test";
import { checkClient, emit } from "./source.mjs";

function example(source) {
    const { project, diagnostic } = emit(source);
    assert.equal(diagnostic, null);
    const body = project.files.find(file => file.path === "app/main.rs").text;
    return { project, body };
}

test("an isolated scalar uses a compound update that installs only on success", () => {
    const { project, body } = example(`
        function right(fail: boolean): int32 {
            if (fail) throw new Error("failed");
            return 3;
        }
        export function sum(bad: boolean): int32 {
            let n: int32 = 7;
            try { n += right(bad); } catch (e) { return n; }
            return n;
        }`);
    assert.doesNotMatch(body, /&raw|unsafe \{/);
    assert.match(body, /n \+= \(?match right\(bad\) \{/);
    checkClient(project, "assert_eq!(library::sum(true), 7); assert_eq!(library::sum(false), 10);");
});

test("a field update keeps the two accesses on the selected field", () => {
    const { body, project } = example(`
        type Pair = { x: int32; y: int32 };
        function add(a: mut<Pair>, n: int32): void { a.x += n; }
        export function result(n: int32): int32 {
            let p: Pair = { x: 7, y: 3 };
            add(p, n);
            return p.x + p.y;
        }`);
    assert.match(body, /\ba\.x \+= n;/);
    assert.doesNotMatch(body, /&raw mut \(\*\w+\)\.x;/);
    checkClient(project, "assert_eq!(library::result(4), 14);");
});

test("the two implicit copies reach the synchronous reader as exact sibling references", () => {
    const { body, project } = example(`
        type Pair = { x: string; y: string };
        function same(a: string, b: string): boolean { return a === b; }
        export function run(x: string, y: string): boolean {
            let p: Pair = { x, y };
            return same(p.x, p.y);
        }`);
    assert.match(body, /\(&(\w+)\.x, &\1\.y\)/);
    assert.doesNotMatch(body, /&raw const/);
    checkClient(
        project,
        `
        let a = String::from("a");
        let b = String::from("b");
        assert!(library::run(&a, &a));
        assert!(!library::run(&a, &b));`,
    );
});

test("a text update appends in place", () => {
    const { body, project } = example(`
        export function join(x: string): string {
            let text = "before";
            text += x;
            return text;
        }`);
    assert.doesNotMatch(body, /&raw|unsafe \{/);
    assert.match(body, /String::push_str\(&mut text, x\);/);
    checkClient(project, 'assert_eq!(library::join("!"), String::from("before!"));');
});

test("a scalar update crossing a wait preserves the old value and the failed route", () => {
    const { body, project } = example(`
        async function right(fail: boolean): Task<int32> {
            if (fail) throw new Error("failed");
            return 3;
        }
        export async function sum(bad: boolean): Task<int32> {
            let n: int32 = 7;
            try { n += await right(bad); } catch (e) { return n; }
            return n;
        }`);
    assert.doesNotMatch(body, /&raw mut|\*mut i32/);
    assert.match(body, /let (\w+) = n;[\s\S]*\breceive!\([\s\S]*\bn = \1 \+ \w+;/);
    checkClient(
        project,
        `
        use tsonic_runtime::task::Delivery::Delivered;
        assert!(matches!(library::sum(true, &library::case_driver::Executor)?.wait().await, Delivered(7)));
        assert!(matches!(library::sum(false, &library::case_driver::Executor)?.wait().await, Delivered(10)));`,
    );
});

test("a saved index is checked before entering the right side", () => {
    const { body, project } = example(`
        function next(calls: mut<int32>): int32 { calls += 1; return 3; }
        export function count(i: uint32): int32 {
            let xs: int32[] = [1, 2];
            let calls: int32 = 0;
            try { xs[i] += next(calls); } catch (e) { return calls; }
            return calls + xs[1];
        }`);
    assert.match(body, /\bcheck[\s\S]*\[\w+ as usize\]/);
    assert.doesNotMatch(body, /get_unchecked|\.as_(?:mut_)?ptr\(\)\.add|&raw mut|\*mut i32/);
    const saved = body.match(/(\w+)\[(\w+) as usize\]/);
    assert.ok(saved);
    assert.equal(body.split(saved[0]).length - 1, 2);
    checkClient(project, "assert_eq!(library::count(2)?, 0); assert_eq!(library::count(1)?, 6);");
});

test("plain list observations and mutations use Vec methods and preserve absence", () => {
    const { body, project } = example(`
        export function result(): uint32 {
            let xs: int32[] = [1, 2];
            const first = xs.pop();
            const left = xs.len();
            xs.clear();
            if (first === null || first !== 2 || xs.pop() !== null) return 7;
            return left + xs.len();
        }`);
    assert.match(body, /\.pop\(\)[\s\S]*\.len\(\)[\s\S]*\.drain\(\.\.\)/);
    assert.doesNotMatch(body, /list::(?:pop|length|clear)\(/);
    checkClient(project, "assert_eq!(library::result(), 1);");
});

test("text predicates borrow their texts and count both widths", () => {
    const { body, project } = example(`
        import { byteCount, characterCount, contains, endsWith, isEmpty, startsWith } from "common:text";
        export function measure(s: string, word: string): uint32 {
            if (s.isEmpty() || !s.startsWith("λ") || !s.contains(word) || !s.endsWith("😀")) return 0;
            return s.byteCount() + s.characterCount();
        }`);
    assert.match(body, /\bcontains\(s, word\)/);
    assert.doesNotMatch(body.split("pub fn ")[1], /(?:Clone::clone|\.clone\(\))/);
    checkClient(
        project,
        `
        let s = String::from("λB😀");
        assert_eq!(library::measure(&s, "B").unwrap(), 10);
        assert_eq!(library::measure(&s, "").unwrap(), 10);
        assert_eq!(library::measure(&s, "C").unwrap(), 0);`,
    );
});

test("a granted loop guard reads scalar operands in the header and leaves local jumps plain", () => {
    const { project, body } = example(`
        export function count(n: int32): int32 {
            let i: int32 = 0;
            while (i < n) {
                i += 1;
                if (i === 2) continue;
                if (i === 4) break;
            }
            return i;
        }`);
    assert.match(body, /while [^\n]*<[^\n]*\{/);
    assert.doesNotMatch(body, /'outer|'step|u64 as/);
    assert.match(body, /continue;/);
    assert.match(body, /break;/);
    checkClient(project, "assert_eq!(library::count(0), 0); assert_eq!(library::count(6), 4);");
});

test("a continue reaches its step and a post-test follows the first update", () => {
    const { project, body } = example(`
        export function sum(n: int32): int32 {
            let sum: int32 = 0;
            for (let i: int32 = 0; i < n; i += 1) {
                if (i === 2) continue;
                sum += i;
            }
            do { sum += 1; } while (sum < n);
            return sum;
        }`);
    assert.match(body, /for i in 0\.\.n \{/);
    assert.match(body, /continue;/);
    assert.doesNotMatch(body, /break 'step\d+;/);
    assert.match(body, /loop \{[\s\S]*\+[\s\S]*if !\(/);
    checkClient(project, "assert_eq!(library::sum(0), 1); assert_eq!(library::sum(5), 9);");
});

test("failure at a repeated condition reaches its original handler after one update", () => {
    const { project } = example(`
        function test(i: int32): boolean {
            if (i === 1) throw new Error("done");
            return i === 0;
        }
        export function count(): int32 {
            let i: int32 = 0;
            try { while (test(i)) { i += 1; } } catch (e) { return i; }
            return -1;
        }`);
    checkClient(project, "assert_eq!(library::count(), 1);");
});

test("integer literals keep their signed minimum and unsigned maximum without a cast", () => {
    const { project, body } = example(`
        export function small(): int8 { return -128; }
        export function large(): uint32 { return 4294967295; }
        export function half(): int16 { return -32768; }
        export function low(): int32 { return -2147483648; }
        export function wide(): int64 { return -9223372036854775808; }`);
    assert.doesNotMatch(body, /u64 as/);
    assert.match(body, /4294967295u32/);
    assert.match(body, /-9223372036854775808i64/);
    assert.doesNotMatch(body, /(?:return | = )\(-\d+i(?:8|16|32|64)\)/);
    checkClient(
        project,
        `assert_eq!(library::small(), i8::MIN); assert_eq!(library::large(), u32::MAX);
        assert_eq!(library::half(), i16::MIN); assert_eq!(library::low(), i32::MIN);`,
    );
});

test("an unconditional loop keeps the return type of its exits", () => {
    const { project, body } = example(`
        export function positive(n: int32): int32 {
            while (true) { if (n > 0) return n; return 1; }
        }`);
    assert.match(body, /loop \{/);
    assert.doesNotMatch(body, /while true/);
    checkClient(project, "assert_eq!(library::positive(-1), 1); assert_eq!(library::positive(3), 3);");
});

test("a checked record of two texts is built and lent without raw storage", () => {
    const { project, body } = example(`
        type Pair = { x: string, y: string };
        function same(x: string, y: string): boolean { return x === y; }
        export function run(x: string, y: string): boolean {
            const a: Pair = { x, y };
            return same(a.x, a.y);
        }`);
    assert.match(body, /= Pair \{ x: \w+, y: \w+ \}/);
    assert.match(body, /&(\w+)\.x, &\1\.y/);
    assert.doesNotMatch(body, /unsafe \{|&raw/);
    checkClient(
        project,
        `let a = String::from("a"); let b = String::from("b");
        assert!(library::run(&a, &a)); assert!(!library::run(&a, &b));`,
    );
});

test("record stores keep source order through failure of the second argument", () => {
    const { project, body } = example(`
        type Pair = { x: int32, y: int32 };
        function mark(log: mut<int32>, v: int32, fail: boolean): int32 {
            log = log * 10 + v;
            if (fail) throw new Error("stop");
            return v;
        }
        export function run(bad: boolean): int32 {
            let log: int32 = 0;
            try {
                const p: Pair = { y: mark(log, 2, false), x: mark(log, 1, bad) };
                return log * 100 + p.x * 10 + p.y;
            } catch (e) { return log; }
        }`);
    assert.match(body, /= Pair \{ x: \w+, y: \w+ \}/);
    checkClient(project, "assert_eq!(library::run(false), 2112); assert_eq!(library::run(true), 21);");
});

test("an empty reference retains its identity beside a plain unit value", () => {
    const { project } = example(`import { reference } from "lang:classes";

        @reference class Cell { constructor() {} }
        class Unit { constructor() {} }
        export function run(): boolean {
            const a = new Cell();
            const b = new Cell();
            const u = new Unit();
            return a === a && a !== b;
        }`);
    const text = project.files.map(file => file.text).join("\n");
    assert.match(text, /pub struct Unit;/);
    assert.match(text, /pub\(crate\) _identity: u8/);
    checkClient(project, "assert!(library::run());");
});

test("a complete fixed pair binds both values in a single array pattern", () => {
    const { project, body } = example(`
        export function run(x: int32): int32 {
            const pair: int32[2] = [x, 2];
            const [a, b] = move(pair);
            return a * 10 + b;
        }`);
    assert.match(body, /let \[a, b(?:, \.\.)?\] = pair;/);
    assert.doesNotMatch(body, /items\.next|into_iter|drop\(items\)/);
    checkClient(project, "assert_eq!(library::run(4), 42);");
});

test("a fully consumed record moves both layout fields in one pattern", () => {
    const { project, body } = example(`
        type Pair = { x: int32, y: int32 };
        export function run(n: int32): int32 {
            const pair: Pair = { x: n, y: 2 };
            const { x, y } = move(pair);
            return x * 10 + y;
        }`);
    assert.match(body, /let Pair \{ x, y(?:, \.\.)? \} = pair;/);
    assert.doesNotMatch(body, /source\.field/);
    checkClient(project, "assert_eq!(library::run(4), 42);");
});

test("a fixed gap and short dynamic list retain their separate destinations", () => {
    const { project, body } = example(`
        export function gap(n: int32): int32 {
            const triple: int32[3] = [n, 9, 2];
            const [a, , b] = move(triple);
            return a * 10 + b;
        }
        export function rest(values: owned<int32[]>): int32[] {
            const [first, , third, ...tail] = move(values);
            if (third === 0) return [0];
            return move(tail);
        }`);
    assert.match(body, /items\.next\(\)/);
    checkClient(
        project,
        `assert_eq!(library::gap(4), 42);
        assert_eq!(library::rest(vec![1]).unwrap_err().to_string(), "Error: The index is out of range");
        assert_eq!(library::rest(vec![1, 2, 3, 4, 5])?, vec![4, 5]);`,
    );
});

test("checked fixed and empty arrays preserve ordinary subscript places through fields", () => {
    const { body } = example(`
        type Pair = { first: int32, second: int32 };
        export function fixed(i: uint32): int32 {
            let xs: Pair[2] = [{ first: 2, second: 9 }, { first: 4, second: 8 }];
            xs[i].first = 7;
            return xs[1].first;
        }
        export function empty(xs: int32[0], i: uint32): int32 { return xs[i]; }`);
    assert.match(body, / as usize\]\.first/);
    assert.match(body, /\bcheck/);
    assert.doesNotMatch(body, /get_unchecked|\.cast::<|\.add\(/);
});

test("acknowledged writes to lists, arrays and slices keep their address and restore checks under --test", () => {
    for (const type of ["int32[]", "int32[4]", "Slice<int32>"]) {
        const source = `import { unsafe } from "lang:unsafe";
export function set(a: mut<${type}>, i: uint32): void {
            unsafe(() => (a[i] = 3));
        }`;
        for (const mode of [false, true]) {
            const { project, diagnostic } = emit(source, false, mode);
            assert.equal(diagnostic, null);
            const text = project.files.map(file => file.text).join("\n");
            assert.equal(text.match(/\bcheck\(/g)?.length ?? 0, Number(mode));
            assert.doesNotMatch(text, /get_unchecked|mod ts0_index_|unsafe \{/);
            assert.match(text, /\[\w+ as usize\] = 3i32/);
            const init = type === "int32[]" ? "vec![0; 4]" : "[0; 4]";
            checkClient(
                project,
                `let mut a = ${init};
        library::set(&mut a, 2)?;
        ${mode ? 'assert_eq!(library::set(&mut a, 4).unwrap_err().to_string(), "Error: The index is out of range");' : ""}
        assert_eq!(a, [0, 0, 3, 0]);`,
            );
        }
    }
});

test("a fixed C name isolates the attribute and keeps Rust calls on the implementation", () => {
    const { body } = example(`import { attr, cname } from "lang:attributes";

        attr(cname("score")); export function score(x: int32, y: uint32): int32 {
            if (y === 0) return 0;
            return x;
        }
        attr(cname("reset_score")); export function reset(): void {}
        export function useScore(x: int32): int32 { return score(x, 1); }`);
    assert.equal(body.match(/#\[unsafe\(export_name/g)?.length, 2);
    const symbol = body.match(
        /mod ts0_export_f\d+ \{[^}]*export_name = "score"[^}]*pub extern "C" fn entry\(a0: i32, a1: u32\) -> i32 \{ super::(score)\(a0, a1\) \}/,
    );
    assert.ok(symbol, body);
    assert.ok(body.includes("pub fn " + symbol[1] + "("));
    assert.ok(body.includes(symbol[1] + "(x, 1u32)"));
    assert.match(body, /export_name = "reset_score"[^}]*fn entry\(\) -> \(\) \{ super::\w+\(\) \}/);
    assert.doesNotMatch(body, /unsafe \{|::entry\(/);
});

test("a scoped loop tail falls through to its step and an outer continue keeps its destination", () => {
    const { project, body } = example(`
        export function direct(n: int32): int32 {
            let sum: int32 = 0;
            for (let i: int32 = 0; i < n; i += 1) {
                { sum += i; }
            }
            return sum;
        }
        export function outer(n: int32): int32 {
            let sum: int32 = 0;
            top: for (let i: int32 = 0; i < n; i += 1) {
                for (let j: int32 = 0; j < n; j += 1) {
                    if (j === i) continue top;
                    sum += 1;
                }
                sum += 100;
            }
            return sum;
        }`);
    assert.equal(body.match(/break 'step\d+;/g)?.length, 1, body);
    assert.doesNotMatch(body, /continue;/);
    checkClient(project, "assert_eq!(library::direct(4), 6); assert_eq!(library::outer(4), 6);");
});

test("atomic exchange returns the observed value on either outcome and prepares both operands before the write", () => {
    const { project, body } = example(`import { Atomic } from "common:atomic";

        function digit(log: Atomic<int32>, n: int32): int32 {
            log.store(log.load() * 10 + n);
            return n;
        }
        function fail(): int32 { throw new Error("stop"); }
        export function update(): int32 {
            const log = new Atomic<int32>(0);
            const cell = new Atomic<int32>(1);
            if (cell.compareExchange(digit(log, 1), digit(log, 2)) !== 1) return -1;
            if (cell.compareExchange(1, digit(log, 3)) !== 2) return -2;
            try { cell.compareExchange(2, fail()); } catch (e) { return log.load() * 10 + cell.load(); }
            return -3;
        }`);
    assert.match(body, /if \w+\.compare_exchange\(&digit\(&log, 1i32\), &digit\(&log, 2i32\)\) != 1/);
    checkClient(project, "assert_eq!(library::update(), 1232);");
});

test("an atomic cell exchanges a boolean and every signed and unsigned width", () => {
    const types = ["boolean", ...[8, 16, 32, 64].flatMap(n => ["int" + n, "uint" + n])];
    const { project, body } = example(
        'import { Atomic } from "common:atomic";' +
            types
                .map(
                    (type, i) => `
        export function change${i}(before: ${type}, after: ${type}): ${type} {
            const cell = new Atomic<${type}>(before);
            cell.compareExchange(before, after);
            return cell.load();
        }`,
                )
                .join("\n"),
    );
    const all = project.files.map(file => file.text).join("\n");
    assert.equal(all.match(/\bstruct Atomic\w*\s*</g)?.length, 1);
    assert.match(
        all,
        /struct Atomic<T:\s*(?:tsonic_runtime::atomic::)?Scalar>\s*\{[^}]*word: (?:tsonic_runtime::atomic::)?Cell<T>,/,
    );
    assert.doesNotMatch(all, /\bFetchAdd\b/);
    checkClient(
        project,
        types
            .map((type, i) =>
                type === "boolean"
                    ? "assert!(library::change0(false, true));"
                    : `assert_eq!(library::change${i}(0, 1), 1);`,
            )
            .join("\n"),
    );
});

test("two retained sibling references update their own fields without borrowing the entire owner", () => {
    const { project, body } = example(`
        type Pair = { x: int32, y: int32 };
        function both(a: mut<Pair>): int32 {
            let p: mut<int32> = a.x;
            let q: mut<int32> = a.y;
            p += 3;
            q += 1;
            return a.x + a.y;
        }
        export function siblings(): int32 {
            let a: Pair = { x: 1, y: 2 };
            const n = both(a);
            return n * 100 + a.x * 10 + a.y;
        }
        export function local(x: int32): int32 {
            let n: int32 = x;
            let p: mut<int32> = n;
            p = 5;
            return n;
        }`);
    assert.match(body, /&mut .*\.x/);
    assert.match(body, /&mut .*\.y/);
    assert.doesNotMatch(body, /&raw|\*mut |unsafe \{/);
    checkClient(project, "assert_eq!(library::siblings(), 743); assert_eq!(library::local(3), 5);");
});

test("ordered tests run a failing suffix only on a miss", () => {
    const { body, project } = example(`
        function later(x: int32): int32 {
            if (x !== 3) throw new Error("late");
            return x;
        }
        export function select(x: int32): int32 {
            let n: int32 = 0;
            if (x === 1) n = 7;
            else if (2 === x) n = 8;
            else if (later(x) === 3) n = 9;
            return n + 1;
        }`);
    assert.match(body, /if x == 1 \{[\s\S]*if 2 == x \{[\s\S]*if later\(x\)\? == 3 \{/);
    checkClient(
        project,
        `
        assert_eq!(library::select(1).unwrap(), 8);
        assert_eq!(library::select(2).unwrap(), 9);
        assert_eq!(library::select(3).unwrap(), 10);
        assert!(library::select(4).is_err());`,
    );
});

test("ordered tests require distinct keys and one stable place", () => {
    const { body, project } = example(`
        export function two(x: int32, y: int32): int32 {
            if (x === 1) return 1; else if (y === 2) return 2; else return 3;
        }
        export function duplicate(x: int32): int32 {
            if (x === 5) return 1; else if (5 === x) return 2; else return 3;
        }`);
    assert.doesNotMatch(body, /match /);
    checkClient(
        project,
        `
        assert_eq!(library::two(1, 2), 1);
        assert_eq!(library::two(2, 0), 3);
        assert_eq!(library::two(0, 2), 2);
        assert_eq!(library::duplicate(5), 1);
        assert_eq!(library::duplicate(1), 3);`,
    );
});

test("ordered tests read borrowed text, booleans and closed tags", () => {
    const { body, project } = example(`
        export function text(x: string): int32 {
            if (x === "a") return 1; else if ("b" === x) return 2; else return 3;
        }
        export function signed(x: int32): int32 {
            switch (x) { case -2: return 4; case 2: return 5; default: return 6; }
        }
        export function truth(x: boolean): int32 {
            if (x === true) return 4; else if (x === false) return 5; else return 6;
        }
        function tags(x: string | int32 | boolean): int32 {
            if (is<string>(x)) return 7; else if (is<int32>(x)) return 8; else return 9;
        }
        export function select(): int32 { return tags("hello") + tags(1) + tags(false); }`);
    assert.match(body, /match x \{\s*-2i32 =>/);
    assert.doesNotMatch(body.split("pub fn select")[0], /(?:Clone::clone|\.clone\(\))/);
    checkClient(
        project,
        `
        assert_eq!(library::text("b"), 2);
        assert_eq!(library::text("c"), 3);
        assert_eq!(library::signed(-2), 4);
        assert_eq!(library::truth(true), 4);
        assert_eq!(library::truth(false), 5);
        assert_eq!(library::select(), 24);`,
    );
});

test("ordered tests keep a thousand integer and text cases flat", () => {
    const cases = key => Array.from({ length: 1000 }, (_, i) => `case ${key(i)}: return ${i};`).join("\n");
    const { body, project } = example(`
        export function integer(x: int32): int32 {
            switch (x) { ${cases(i => i)} default: return 1000; }
        }
        export function text(x: string): int32 {
            switch (x) { ${cases(i => '"' + i + '"')} default: return 1000; }
        }`);
    assert.equal(body.match(/\bmatch /g)?.length, 2);
    assert.equal(body.match(/ => /g)?.length, 2002);
    checkClient(
        project,
        `
        assert_eq!(library::integer(999), 999);
        assert_eq!(library::integer(-1), 1000);
        assert_eq!(library::text("981"), 981);
        assert_eq!(library::text("-"), 1000);`,
    );
});

test("fixed mutable arguments share one checked split per array in source order", () => {
    const { body } = example(`
        function change(a: mut<int32>, b: mut<int32>, c: mut<int32>, d: mut<int32>): void {
            a += b;
            c += d;
        }
        export function update(x: mut<int32[3]>, y: mut<int32[3]>): void {
            change(x[2], y[1], x[0], y[2]);
        }
        export function separate(x: mut<int32[3]>, y: mut<int32[3]>): void {
            functionPair(x[1], y[1]);
        }
        function functionPair(a: mut<int32>, b: mut<int32>): void { a += b; }
    `);
    assert.equal(body.match(/\.get_disjoint_mut\(/g)?.length, 2);
    assert.match(body, /get_disjoint_mut\(\[2usize, 0usize\]\)/);
    assert.match(body, /get_disjoint_mut\(\[1usize, 2usize\]\)/);
    assert.doesNotMatch(body, /&raw|\.get_unchecked|unsafe \{/);
});

test("a checked local loan retains its chosen element when the index changes", () => {
    const { body } = example(`
        export function change(xs: mut<int32[]>, i: uint32): void {
            let at: uint32 = i;
            let a: mut<int32> = xs[at];
            at = 0;
            a += 4;
        }`);
    assert.equal(body.match(/\bcheck\w*\(/g)?.length, 1);
    assert.match(body, /= &mut .+\[\w+ as usize\]/);
    assert.doesNotMatch(body, /&raw|\*mut i32|unsafe \{/);
});

test("a failed constructor ends either the installed field or the assembled receiver", () => {
    const { body, project } = example(`import { drop } from "lang:classes";

        class Part {
            value: int32;
            constructor(n: int32) { this.value = n; }
            @drop close(this: mut<this>): void { this.value += 1; }
        }
        function check(n: int32): int32 { return 12 / n; }
        class Pair {
            first: Part;
            second: int32;
            constructor(n: int32) {
                this.first = new Part(n);
                this.second = check(n);
                check(n-1);
            }
        }
        export function read(n: int32): int32 {
            const pair = new Pair(n);
            return pair.second;
        }`);
    assert.doesNotMatch(body, /tsonic_runtime::Space|&raw (?:mut|const) \(\*/);
    assert.match(
        body,
        /\{ let _released = (first); \};[^]*?(\w+) = Pair \{ \1, second \};[^]*?\{ let _released = \2; \};/,
    );
    assert.match(body, /impl Drop for Part [^]*?self\.close\(\);/);
    assert.doesNotMatch(body, /impl Drop for Pair /);
    checkClient(
        project,
        "assert!(library::read(0).is_err());assert!(library::read(1).is_err());assert_eq!(library::read(4)?,3);",
    );
});

test("nested fixed mutable arguments split a repeated outer index only once", () => {
    const { project, body } = example(`
        function change(a: mut<int32>, b: mut<int32>, c: mut<int32>): void {
            a += 1;
            b += 2;
            c += 3;
        }
        export function run(): int32 {
            let m: int32[2][2] = [[1,2],[3,4]];
            change(m[1][0], m[0][1], m[1][1]);
            return m[1][0] * 100 + m[0][1] * 10 + m[1][1];
        }
    `);
    assert.match(body, /get_disjoint_mut\(\[1usize, 0usize\]\)/);
    assert.match(body, /get_disjoint_mut\(\[0usize, 1usize\]\)/);
    assert.doesNotMatch(body, /&raw|\.get_unchecked/);
    checkClient(project, "assert_eq!(library::run(), 447);");
});

test("the fields of a conditional holder retain one release after the last use of its loan", () => {
    const { project, body } = example(`import { drop } from "lang:classes";
        class Part {
            count: mut<int32, count>;
            constructor(count: mut<int32>) { this.count = count; }
            @drop close(this: mut<Part>): void { this.count += 1; }
        }
        class Holder {
            source: mut<int32, source>;
            left: origins<Part, left>;
            right: origins<Part, right>;
            constructor(source: mut<int32>, left: owned<Part>, right: owned<Part>) {
                this.source = source;
                this.left = move(left);
                this.right = move(right);
            }
            bump(this: mut<Holder>): void { this.source += 2; }
        }
        function consume(h: owned<Holder>): int32 { return h.source; }
        export function run(early: boolean): int32 {
            let n: int32 = 3;
            let a: int32 = 0;
            let b: int32 = 0;
            let prior: int32 = 0;
            {
                let h = new Holder(n, new Part(a), new Part(b));
                h.bump();
                if (early) prior = consume(move(h));
                n += 1;
            }
            return 100 * n + 10 * a + b + prior;
        }`);
    const occupied = /if let Some\(_\) = h \{([^}]+)\}/.exec(body)?.[1];
    assert.ok(occupied, body);
    assert.equal(occupied.match(/h\.take\(\)\.unwrap\(\)/g)?.length, 1, occupied);
    assert.match(occupied, /Some\(\w+\.left\)/);
    assert.match(occupied, /Some\(\w+\.right\)/);
    assert.doesNotMatch(body, /unsafe \{/);
    checkClient(project, "assert_eq!(library::run(false), 611); assert_eq!(library::run(true), 616);");
});

test("a field read on only one arm still ends once at the common exit", () => {
    const { project } = example(`import { drop } from "lang:classes";
        class Ticket {
            closes: mut<int32, closes>;
            tag: int32;
            constructor(closes: mut<int32>) { this.closes = closes; this.tag = 7; }
            @drop close(this: mut<Ticket>): void { this.closes += 1; }
        }
        class Holder {
            source: mut<int32, source>;
            ticket: origins<Ticket, ticket>;
            constructor(source: mut<int32>, ticket: owned<Ticket>) {
                this.source = source;
                this.ticket = move(ticket);
            }
            bump(this: mut<Holder>): void { this.source += 1; }
            follow(this: mut<Holder>, mode: int32): boolean {
                this.bump();
                if (mode < 0) throw new Error("before branch");
                return mode > 0;
            }
        }
        export function run(read: boolean): int32 {
            let closes: int32 = 0;
            let source: int32 = 0;
            let seen: int32 = 0;
            {
                let holder = new Holder(source, new Ticket(closes));
                holder.bump();
                if (read) {
                    source += 1;
                    seen = holder.ticket.tag;
                }
            }
            return 100 * closes + 10 * source + seen;
        }
        export function checked(mode: int32): int32 {
            let closes: int32 = 0;
            let source: int32 = 0;
            let seen: int32 = 0;
            try {
                let holder = new Holder(source, new Ticket(closes));
                if (holder.follow(mode)) {
                    source += 1;
                    seen = holder.ticket.tag;
                }
            } catch (e) {
                seen = closes * 3;
            }
            return 100 * closes + 10 * source + seen;
        }`);
    checkClient(
        project,
        `
        assert_eq!(library::run(false), 110);
        assert_eq!(library::run(true), 127);
        assert_eq!(library::checked(-1), 113);
        assert_eq!(library::checked(0), 110);
        assert_eq!(library::checked(1), 127);
    `,
    );
});

test("a conditional holder retains both fields across disjoint reads after the loan ends", () => {
    for (const refill of [false, true]) {
        const { project, body } = example(`import { drop } from "lang:classes";
        class Ticket {
            closes: mut<int32, closes>;
            tag: int32;
            constructor(closes: mut<int32>, tag: int32) {
                this.closes = closes;
                this.tag = tag;
            }
            @drop close(this: mut<Ticket>): void { this.closes += 1; }
        }
        class Bundle {
            source: mut<int32, source>;
            left: origins<Ticket, left>;
            right: origins<Ticket, right>;
            constructor(source: mut<int32>, left: owned<Ticket>, right: owned<Ticket>) {
                this.source = source;
                this.left = move(left);
                this.right = move(right);
            }
            bump(this: mut<Bundle>): void { this.source += 1; }
        }
        function finish(bundle: owned<Bundle>): int32 { return bundle.source; }
        export function run(mode: int32): int32 {
            let source: int32 = 0;
            let a: int32 = 0;
            let b: int32 = 0;
            let c: int32 = 0;
            let d: int32 = 0;
            let alternate: int32 = 0;
            let seen: int32 = 0;
            {
                let bundle = new Bundle(source, new Ticket(a, 4), new Ticket(b, 7));
                bundle.bump();
                if (mode < 0) {
                    seen = finish(move(bundle));
                    ${refill ? "if (mode < -1) bundle = new Bundle(alternate, new Ticket(c, 2), new Ticket(d, 3));" : ""}
                } else if (mode === 0) {
                    source += 1;
                    seen = bundle.left.tag;
                } else {
                    source += 2;
                    seen = bundle.right.tag;
                }
                source += 1;
            }
            return 100000 * c + 10000 * d + 1000 * a + 100 * b + 10 * source + seen;
        }`);
        assert.doesNotMatch(body, /unsafe \{/);
        checkClient(
            project,
            `
        assert_eq!(library::run(-2), ${refill ? 111121 : 1121});
        assert_eq!(library::run(-1), 1121);
        assert_eq!(library::run(0), 1134);
        assert_eq!(library::run(1), 1147);
    `,
        );
    }
});

test("a packed constructor wraps reduced fields and preserves the aligned array stride", () => {
    const { project } = example(`
        import { attr, packed, align } from "lang:attributes";
        import { Plain } from "lang:capabilities";
        attr(packed(1), align(4));
        class Entry implements Plain {
            tag: uint8;
            value: uint32;
            constructor(tag: uint8, n: uint32) { this.tag = tag; this.value = n; }
        }
        export function result(n: uint32): uint32 {
            let cells: Entry[2] = [new Entry(1, n), new Entry(2, 18)];
            cells[0].value = cells[0].value + 1;
            if (cells[1].tag !== 2 || cells[1].value !== 18) throw new Error("neighbor");
            return cells[0].value;
        }`);
    checkClient(project, "assert_eq!(library::result(40)?, 41);");
});

test("intact and separated arrivals both end all fields with locally handled failures", () => {
    const { project } = example(`import { drop } from "lang:classes";
        class Ticket {
            count: mut<int32, count>;
            tag: int32;
            constructor(count: mut<int32>, tag: int32) {
                this.count = count;
                this.tag = tag;
            }
            @drop close(this: mut<Ticket>): void {
                try {
                    if (this.tag !== 0) throw new Error("ticket");
                    this.count += 1;
                } catch {
                    this.count += this.tag;
                }
            }
        }
        class Bundle {
            source: mut<int32, source>;
            left: origins<Ticket, left>;
            right: origins<Ticket, right>;
            constructor(source: mut<int32>, left: owned<Ticket>, right: owned<Ticket>) {
                this.source = source;
                this.left = move(left);
                this.right = move(right);
            }
        }
        function consume(item: owned<Bundle>): int32 { return item.source; }
        export function run(replaceOwner: boolean): int32 {
            let source: int32 = 0;
            let alternate: int32 = 0;
            let a: int32 = 0;
            let b: int32 = 0;
            let c: int32 = 0;
            let d: int32 = 0;
            let tag: int32 = 0;
            {
                let item = new Bundle(source, new Ticket(a, replaceOwner ? 0 : 1), new Ticket(b, replaceOwner ? 0 : 2));
                if (replaceOwner) {
                    tag = consume(move(item));
                    if (tag === 0) item = new Bundle(alternate, new Ticket(c, 1), new Ticket(d, 2));
                    source += 1;
                } else {
                    source += 1;
                    tag = item.left.tag;
                }
                source += 1;
            }
            return a + 10 * b + 100 * c + 1000 * d + 10000 * source + 100000 * tag;
        }`);
    checkClient(project, "assert_eq!(library::run(false), 120021); assert_eq!(library::run(true), 22111);");
});

test("two optional locals lend their payloads in the true arm in source order", () => {
    const { body, project } = example(`
        function read(n: int32): int32 | null { if (n < 0) return null; return n; }
        export function sum(a: int32, b: int32): int32 {
            const left = read(a);
            const right = read(b);
            if (left !== null && right !== null) return left + right;
            return 0;
        }`);
    assert.match(
        body,
        /let left = read\(a\);[\s\S]*let right = read\(b\);[\s\S]*if let \(Some\(left\), Some\(right\)\) = \(&left, &right\)/,
    );
    assert.doesNotMatch(body, /unreachable!\(\)/);
    checkClient(
        project,
        "assert_eq!(library::sum(2, 5), 7); assert_eq!(library::sum(-1, 2), 0); assert_eq!(library::sum(2, -1), 0);",
    );
});

test("an optional condition never speculates a failing right operand", () => {
    const { project } = example(`
        function later(): boolean { throw new Error("ran"); }
        export function skipped(n: int32 | null): int32 {
            if (n !== null && later()) return n;
            return 0;
        }`);
    checkClient(
        project,
        "assert_eq!(library::skipped(None).unwrap(), 0); assert!(library::skipped(Some(1)).is_err());",
    );
});

test("a joint fixed literal and its proven read stay in order with a later checked read", () => {
    const { body, project } = example(`
        // Read the two selected numbers.
        export function pair(i: uint32): int32 {
            const values: int32[4] = [7, 11, 13, 17];
            const next = values[i & 3];
            return next + values[i];
        }
        export function through(i: uint32): int32 {
            try { return pair(i); } catch (e) { return -1; }
        }`);
    assert.match(body, /\/\/ Read the two selected numbers\./);
    assert.match(body, /let values = \[7(?:i32)?, 11(?:i32)?, 13(?:i32)?, 17(?:i32)?\];/);
    assert.match(body, /values\[\(i & 3\) as usize\]/);
    assert.match(body, /\bcheck/);
    checkClient(project, "assert_eq!(library::through(3), 34); assert_eq!(library::through(4), -1);");
});

test("a discarded result and a widened absence keep their effects without inventing a local", () => {
    const { body, project } = example(`
        type Count = { n: int32 };
        function values(counter: mut<Count>): int32[] {
            counter.n += 1;
            return [counter.n];
        }
        function absent(counter: mut<Count>): null {
            counter.n += 2;
            return null;
        }
        function widen(counter: mut<Count>): int32 | null {
            return absent(counter);
        }
        export function count(): int32 {
            let counter: Count = { n: 0 };
            values(counter);
            const payload = widen(counter);
            if (payload !== null) return 0;
            return counter.n;
        }`);
    assert.doesNotMatch(body, /let (?:mut )?[a-zA-Z]\w*(?:: [^;=]+)? = (?:values|absent)\(/);
    checkClient(project, "assert_eq!(library::count(), 3);");
});

test("a single measured read returns the chosen element or reaches its selected handler", () => {
    const { body, project } = example(`
        export function read(xs:int32[], i:uint32):int32 { return xs[i]; }
        export function recover(xs:int32[], i:uint32):int32 {
            try {return xs[i];} catch {return -1;}
        }`);
    assert.match(body, /\bat\([^,]+, i\)\?/);
    assert.match(body, /\bat\([^,]+, i\)\.map_err\(Failure::from\)/);
    assert.doesNotMatch(body, /\bcheck\(|\.len\(\)|as usize/);
    checkClient(
        project,
        `
        let xs=vec![7,31];
        assert_eq!(library::read(&xs,1)?,31);
        assert!(library::read(&xs,2).is_err());
        assert!(library::read(&xs,u32::MAX).is_err());
        assert_eq!(library::recover(&xs,3),-1);
    `,
    );
});

test("a loop shares its block with the step only when body locals need no earlier end", () => {
    const { project, body } = example(`
        export function direct(n:int32):int32 {
            let sum:int32=0;
            for(let i:int32=0;i<=n;i+=1){
                let term:int32=i+1;
                sum+=term;
            }
            return sum;
        }
        export function retained(n:int32):int32 {
            let sum:int32=0;
            for(let i:int32=0;i<=n;i+=1){
                let data:int32[]=[i,1];
                sum+=data[0]+data[1];
            }
            return sum;
        }
    `);
    assert.match(body, /while [^\n]+\{\s*let (?:mut )?term\b/);
    assert.match(body, /while [^\n]+\{\s*\{\s*(?:let [^;]+;\s*)*let (?:mut )?data\b/);
    checkClient(project, "assert_eq!(library::direct(3),10); assert_eq!(library::retained(3)?,10);");
});

test("an existing read reference passes directly through nested calls without losing an authored alias", () => {
    const { project, body } = example(`
        class Source {
            n:int32;
            constructor(n:int32){ this.n=n; }
            get(i:int32):int32{ if(i<0) throw new Error("negative"); return i+this.n; }
        }
        function read(data:Source, n:int32):int32 {
            const source:borrow<Source>=data;
            return source.get(source.get(source.get(n)));
        }
        export function run(n:int32):int32 {
            const data=new Source(3);
            return read(data,n);
        }
    `);
    assert.match(body, /let source = data;/);
    assert.doesNotMatch(body, /let source_\d+ = source;/);
    checkClient(project, "assert_eq!(library::run(2)?,11); assert!(library::run(-1).is_err());");
});
