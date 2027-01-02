import assert from "node:assert/strict";
import test from "node:test";
import { run } from "../../support/generated-program.mjs";

const count = (code, pattern) => [...code.matchAll(pattern)].length;

// Counts the ends of its values. `Note` says in which order they come.
const notes = `import { Cell } from "common:cell";
import { Rc } from "common:rc";
import { drop } from "lang:classes";
type Log = Rc<Cell<int32>>;
class Note {
    readonly id: int32;
    private readonly log: Log;
    constructor(id: int32, log: Log) { this.id = id; this.log = log.clone(); }
    @drop end(this: mut<Note>): void { this.log.value.set(this.log.value.get() * 10 + this.id); }
}
function use(a: Note, b: Note): int32 { return a.id + b.id; }
function own(a: Note): int32 { return a.id; }
function start(): Log { return new Rc<Cell<int32>>(new Cell<int32>(0)); }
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
import { Cell } from "common:cell";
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
    const sum = new Cell<int32>(0);
    const items: int32[] = [1, 2, 3];
    each(items, item => { sum.set(sum.get() + item); });
    if (sum.get() !== 6) throw new Error("sum");
}`);
    assert.match(code, /internal abstract class FunctionRefIn<T1, T2, U> : Callable/);
    assert.match(code, /internal abstract class FunctionValue<T, U> : Callable/);
    assert.match(code, /internal abstract class Function<T, U> : Callable/);
    assert.doesNotMatch(code, /Procedure/);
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
function called(ended: Log): int32 { const f = make(new Note(1, ended), new Note(2, ended)); return f() + f(); }
function unused(ended: Log): void { const f = make(new Note(3, ended), new Note(4, ended)); }
function handed(ended: Log): int32 { const f = make(new Note(5, ended), new Note(6, ended)); const g = move(f); return g(); }
function discarded(ended: Log): void { make(new Note(7, ended), new Note(8, ended)); }
export function main(): void {
    const ended = start();
    if (called(ended) !== 6 || ended.value.get() !== 21) throw new Error("called");
    ended.value.set(0); unused(ended);
    if (ended.value.get() !== 43) throw new Error("unused");
    ended.value.set(0);
    if (handed(ended) !== 11 || ended.value.get() !== 65) throw new Error("moved");
    ended.value.set(0); discarded(ended);
    if (ended.value.get() !== 87) throw new Error("discarded");
}`);
});

test("they end once after a failure and out of a list", () => {
    run(`${notes}function fail(a: Note): int32 { if (a.id > 0) { throw new Error("stop"); } return 0; }
function failing(ended: Log): int32 { const a = new Note(1, ended); const f = move(() => fail(a)); return f(); }
function listed(ended: Log): int32 {
    let list: (() => int32)[] = [];
    for (let i: int32 = 1; i < 4; i += 1) { const a = new Note(i, ended); list.push(move(() => own(a))); }
    let sum: int32 = 0;
    for (const f of list) { sum += f(); }
    return sum;
}
export function main(): void {
    const ended = start();
    let failed = false;
    try { failing(ended); } catch (error) { failed = true; }
    if (!failed || ended.value.get() !== 1) throw new Error("failure");
    ended.value.set(0);
    if (listed(ended) !== 6 || ended.value.get() !== 321) throw new Error("list");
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
    const ended = start();
    const first = new Note(1, ended);
    let chain: () => int32 = move(() => own(first));
    for (let i: int32 = 0; i < 200000; i += 1) { chain = wrap(move(chain)); }
    if (ended.value.get() !== 0) throw new Error("early");
    chain = () => 2;
    if (ended.value.get() !== 1 || chain() !== 2) throw new Error("chain");
}`);
});

test("a function without a result stands where a type parameter gives the result", () => {
    const code = run(`import { Cell } from "common:cell";
import { Rc } from "common:rc";
class Work<T> { run: () => T; constructor(run: owned<() => T>) { this.run = move(run); } }
function work<T>(run: owned<() => T>): Work<T> { return new Work<T>(move(run)); }
function call(run: () => void): void { run(); }
export function main(): void {
    const count = new Rc<Cell<int32>>(new Cell<int32>(0));
    const own = count.clone();
    const made = work<void>(move((): void => { own.value.set(own.value.get() + 1); }));
    made.run();
    call(made.run);
    call(() => { if (count.value.get() === 2) { return; } count.value.set(9); });
    if (count.value.get() !== 2) throw new Error("count");
    const number = work<int32>(() => 4);
    if (number.run() !== 4) throw new Error("number");
}`);
    assert.match(code, /Function<(global::Tsonic\.Runtime\.)?Unit>/);
});
