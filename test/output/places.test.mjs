import assert from "node:assert/strict";
import test from "node:test";
import { checkClient, emit } from "./source.mjs";

function example(source) {
    const { project, diagnostic } = emit(source);
    assert.equal(diagnostic, null);
    const body = project.files.find(file => file.path.endsWith("/m0.rs")).text;
    return { project, body };
}

test("an update reads the old scalar before the right side and installs only on success", () => {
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
    assert.match(body, /(\w+) = (\w+);[\s\S]*crate::\w+::\w+\([\s\S]*\2 = \(\1\)\.wrapping_add/);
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
    assert.match(body, /(\w+) = (\(\*\w+\)\.field0);[\s\S]*\2 = \(\1\)\.wrapping_add/);
    assert.doesNotMatch(body, /&raw mut \(\*\w+\)\.field0;/);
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
    assert.match(body, /\(&(\w+)\.field0, &\1\.field1\)/);
    assert.doesNotMatch(body, /&raw const/);
    checkClient(project, `
        let a = Text::literal("a");
        let b = Text::literal("b");
        assert!(library::run(&a, &a));
        assert!(!library::run(&a, &b));`);
});

test("an immediate text update preserves the granted prefix swap", () => {
    const { body, project } = example(`
        export function join(x: string): string {
            let text = "before";
            text += x;
            return text;
        }`);
    assert.doesNotMatch(body, /&raw|unsafe \{/);
    assert.match(body, /words::extend[\s\S]*mem::swap/);
    checkClient(project, 'assert_eq!(library::join(&Text::literal("!")), Text::literal("before!"));');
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
    assert.match(body, /(\w+) = (\w+);[\s\S]*\.wait\(\)\.await[\s\S]*\2 = \(\1\)\.wrapping_add/);
    checkClient(project, `
        use tsonic_runtime::task::Delivery::Delivered;
        assert!(matches!(library::sum(true)?.wait().await, Delivered(7)));
        assert!(matches!(library::sum(false)?.wait().await, Delivered(10)));`);
});

test("a saved index is checked before entering the right side", () => {
    const { project } = example(`
        function next(calls: mut<int32>): int32 { calls += 1; return 3; }
        export function count(i: uint32): int32 {
            let xs: int32[] = [1, 2];
            let calls: int32 = 0;
            try { xs[i] += next(calls); } catch (e) { return calls; }
            return calls + xs[1];
        }`);
    checkClient(project, "assert_eq!(library::count(2)?, 0); assert_eq!(library::count(1)?, 6);");
});

test("plain list observations and mutations use Vec methods and preserve absence", () => {
    const { body, project } = example(`
        export function result(): uint32 {
            let xs: int32[] = [1, 2];
            const first = xs.pop();
            const left = xs.count;
            xs.clear();
            if (first === null || first !== 2 || xs.pop() !== null) return 7;
            return left + xs.count;
        }`);
    assert.match(body, /\.pop\(\)[\s\S]*\.len\(\)[\s\S]*\.clear\(\)/);
    assert.doesNotMatch(body, /list::(?:pop|length|clear)\(/);
    checkClient(project, "assert_eq!(library::result(), 1);");
});

test("text predicates borrow a string or use a literal scalar and count both widths", () => {
    const { body, project } = example(`
        export function measure(s: string, word: string): uint32 {
            if (s.isEmpty || !s.startsWith("λ") || !s.contains(word) || !s.endsWith("😀")) return 0;
            return s.byteCount + s.characterCount;
        }`);
    assert.match(body, /\.contains\(.*\.as_str\(\)/);
    assert.match(body, /\.chars\(\)\)\.count\(\)/);
    checkClient(project, `
        let s = Text::literal("λB😀");
        assert_eq!(library::measure(&s, &Text::literal("B")), 10);
        assert_eq!(library::measure(&s, &Text::literal("")), 10);
        assert_eq!(library::measure(&s, &Text::literal("C")), 0);`);
});
