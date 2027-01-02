import assert from "node:assert/strict";
import test from "node:test";
import { run } from "../../support/generated-program.mjs";

const count = (code, pattern) => [...code.matchAll(pattern)].length;

// Counts the ends of its values. `Note` says in which order they come.
const notes = `import { Cell } from "common:cell";
const ended = new Cell<int32>(0);
class Note {
    readonly id: int32;
    constructor(id: int32) { this.id = id; }
    @drop end(this: mut<Note>): void { ended.set(ended.get() * 10 + this.id); }
}
function use(a: Note, b: Note): int32 { return a.id + b.id; }
`;

test("an arrow is a class with its captures, and one object without captures", () => {
    const code = run(`import { Copy } from "lang:capabilities";
function map<T, U extends Copy>(items: T[], f: (item: T) => U): origins<U[], f> {
    let out: U[] = [];
    for (const item of items) { out.push(f(item)); }
    return move(out);
}
function add(numbers: int32[], by: int32): int32[] { return map(numbers, n => n + by); }
function double(numbers: int32[]): int32[] { return map(numbers, n => n * 2); }
export function main(): void {
    const numbers: int32[] = [1, 2, 3];
    const sums = add(numbers, 10);
    const twice = double(numbers);
    const names: string[] = ["a", "b"];
    const same = map(names, name => name === "b");
    if (sums[2] !== 13 || twice[1] !== 4 || same[0] || !same[1]) throw new Error("map");
}`);
    assert.match(code, /internal abstract class Function<T, U> : Callable/);
    assert.match(code, /internal abstract U Invoke\(in T a0\);/);
    assert.match(code, /class \w+\(int by\) : Function<int, int>/);
    assert.match(code, /internal static readonly \w+ Shared = new\(\);/);
    assert.match(code, /f\.Invoke\((?:in )?item\)/);
    assert.equal(count(code, /\bMap\w*<[^>(]*>\([^)]*Function<T, U> f\)/g), 1);
    assert.doesNotMatch(code, /CompilerServices\.D\d|\bE\d+ :|struct E\d/);
});

test("a named function is a value, and its class calls it", () => {
    const code = run(`function twice(n: int32): int32 { return n * 2; }
function size(text: string): int32 { return text === "" ? 0 : 1; }
function ask<T>(item: T, f: (item: T) => int32): int32 { return f(item); }
function pick(first: boolean): (n: int32) => int32 { return first ? twice : n => n + 1; }
export function main(): void {
    if (ask(4, twice) !== 8 || ask("a", size) !== 1) throw new Error("named");
    if (pick(true)(3) !== 6 || pick(false)(3) !== 4) throw new Error("picked");
}`);
    assert.match(code, /class TwiceFunction : Function<int, int>/);
    assert.equal(count(code, /class TwiceFunction\b/g), 1);
});

test("the name of the class says how the inputs are passed", () => {
    const code = run(`import { Copy } from "lang:capabilities";
class Row { n: int32; constructor(n: int32) { this.n = n; } }
function change<T>(item: mut<T>, f: (item: mut<T>, by: int32) => void): void { f(item, 3); }
function take<T, U extends Copy>(item: owned<T>, f: (item: owned<T>) => U): origins<U, f> { return f(move(item)); }
function each<T>(items: T[], f: (item: T) => void): void { for (const item of items) { f(item); } }
export function main(): void {
    let row = new Row(1);
    change(row, (item, by) => { item.n += by; });
    if (row.n !== 4) throw new Error("change");
    let number: int32 = 1;
    change(number, (item, by) => { item += by; });
    if (number !== 4) throw new Error("number");
    if (take(move(row), item => item.n) !== 4) throw new Error("take");
    let sum: int32 = 0;
    const items: int32[] = [1, 2, 3];
    each(items, item => { sum += item; });
    if (sum !== 6) throw new Error("sum");
}`);
    assert.match(code, /internal abstract class ProcedureRefIn<T1, T2> : Callable/);
    assert.match(code, /internal abstract class FunctionValue<T, U> : Callable/);
    assert.match(code, /internal abstract class Procedure<T> : Callable/);
});

test("a function returns the place that it found", () => {
    const code = run(`class Row { n: int32; constructor(n: int32) { this.n = n; } }
class Pair { first: Row; second: Row; constructor(first: owned<Row>, second: owned<Row>) { this.first = move(first); this.second = move(second); } }
function see<T, U>(item: T, f: (item: T) => borrow<U, item>, test: (part: U) => boolean): boolean { return test(f(item)); }
export function main(): void {
    const pair = new Pair(new Row(1), new Row(2));
    if (!see(pair, item => item.second, part => part.n === 2)) throw new Error("second");
    if (see(pair, item => item.first, part => part.n === 2)) throw new Error("first");
}`);
    assert.match(code, /class LendingFunction<T, U> : Callable/);
});

test("the captures of a function end once, the last one first", () => {
    run(`${notes}function make(a: owned<Note>, b: owned<Note>): () => int32 { return move(() => use(a, b)); }
function called(): int32 { const f = make(new Note(1), new Note(2)); return f() + f(); }
function unused(): void { const f = make(new Note(3), new Note(4)); }
function handed(): int32 { const f = make(new Note(5), new Note(6)); const g = move(f); return g(); }
function discarded(): void { make(new Note(7), new Note(8)); }
export function main(): void {
    if (called() !== 6 || ended.get() !== 21) throw new Error("called");
    ended.set(0); unused();
    if (ended.get() !== 43) throw new Error("unused");
    ended.set(0);
    if (handed() !== 11 || ended.get() !== 65) throw new Error("moved");
    ended.set(0); discarded();
    if (ended.get() !== 87) throw new Error("discarded");
}`);
});

test("they end once after a failure and out of a list", () => {
    run(`${notes}function fail(a: Note): int32 { if (a.id > 0) { throw new Error("stop"); } return 0; }
function failing(): int32 { const a = new Note(1); const f = move(() => fail(a)); return f(); }
function listed(): int32 {
    let list: (() => int32)[] = [];
    for (let i: int32 = 1; i < 4; i += 1) { const a = new Note(i); list.push(move(() => a.id)); }
    let sum: int32 = 0;
    for (const f of list) { sum += f(); }
    return sum;
}
export function main(): void {
    let failed = false;
    try { failing(); } catch (error) { failed = true; }
    if (!failed || ended.get() !== 1) throw new Error("failure");
    ended.set(0);
    if (listed() !== 6 || ended.get() !== 321) throw new Error("list");
}`);
});

test("a function that reads a changeable cell sees and keeps the change", () => {
    const code = run(`import { Cell } from "common:cell";
class Counter { readonly hits: Cell<int32>; constructor() { this.hits = new Cell<int32>(0); } }
class Outer { readonly inner: Counter; constructor() { this.inner = new Counter(); } }
function pass<T>(item: T, f: (item: T) => void): void { f(item); }
function twice<T>(item: T, f: (item: T) => void): void { pass(item, f); pass(item, f); }
export function main(): void {
    const counter = new Counter();
    twice(counter, item => { item.hits.set(item.hits.get() + 1); });
    if (counter.hits.get() !== 2) throw new Error("hits");
    const outer = new Outer();
    twice(outer, item => { item.inner.hits.set(item.inner.hits.get() + 1); });
    twice(outer.inner, item => { item.hits.set(item.hits.get() + 1); });
    if (outer.inner.hits.get() !== 4) throw new Error("field");
    twice<int32>(1, item => { if (item !== 1) { throw new Error("number"); } });
}`);
    assert.match(code, /internal abstract void Invoke\(ref T a0\);/);
});

test("a value that can be absent passes through a function", () => {
    run(`import { Copy } from "lang:capabilities";
function map<T, U extends Copy>(item: T, f: (item: T) => U): origins<U, f> { return f(item); }
function none(name: string | null): boolean { return map(name, text => text === null); }
function next(n: int32): int32 | null { return map(n, item => item > 1 ? item : null); }
export function main(): void {
    if (!none(null) || none("a")) throw new Error("text");
    const two = next(2);
    if (next(1) !== null || two === null || two !== 2) throw new Error("number");
}`);
});

test("a deep chain of functions ends without recursion", () => {
    run(`${notes}function wrap(f: owned<() => int32>): () => int32 { return move(() => f()); }
export function main(): void {
    const first = new Note(1);
    let chain: () => int32 = move(() => first.id);
    for (let i: int32 = 0; i < 200000; i += 1) { chain = wrap(move(chain)); }
    if (ended.get() !== 0) throw new Error("early");
    chain = () => 2;
    if (ended.get() !== 1 || chain() !== 2) throw new Error("chain");
}`);
});
