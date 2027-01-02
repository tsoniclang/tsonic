import assert from "node:assert/strict";
import test from "node:test";
import { run } from "../../support/generated-program.mjs";

test("a generic generator gives the items of its type", () => {
    const code = run(`import { Sequence } from "lang:sequences";
import { Clone } from "lang:capabilities";
function* each<T extends Clone>(items: owned<T[]>): Sequence<T> { for (const item of items) { yield item.clone(); } }
function* two<T>(a: owned<T>, b: owned<T>): Sequence<T> { yield move(a); yield move(b); }
function total(): int32 { let n: int32 = 0; for (const x of each<int32>([1, 2, 3])) { n += x; } return n; }
function text(): string { let s = ""; for (const x of each<string>(["a", "b"])) { s += x; } for (const y of two<string>("c", "d")) { s += y; } return s; }
function guarded<T>(items: mut<T[]>, item: owned<T>, fail: boolean): uint32 { try { items.push(move(item)); if (fail) { throw new Error("no"); } return items.len(); } catch { return 0; } }
export function main(): void {
    if (total() !== 6 || text() !== "abcd") throw new Error("each");
    let xs: string[] = [];
    let ns: int32[] = [];
    if (guarded<string>(xs, "a", false) !== 1 || guarded<string>(xs, "b", true) !== 0 || xs.len() !== 2) throw new Error("text guard");
    if (guarded<int32>(ns, 1, true) !== 0 || guarded<int32>(ns, 2, false) !== 2) throw new Error("number guard");
}
`);
    assert.match(code, /static Cursor<T> Each<T, TItems>/);
});

test("a generator ends the items that nobody takes", () => {
    const code = run(`import { Sequence } from "lang:sequences";
import { drop } from "lang:classes";
import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class Mark { log: Arc<Atomic<int32>>; constructor(log: Arc<Atomic<int32>>) { this.log = log.clone(); } @drop end(this: mut<Mark>): void { this.log.value.store(this.log.value.load() + 1); } }
function* two<T>(a: owned<T>, b: owned<T>): Sequence<T> { yield move(a); yield move(b); }
function* all<T>(items: owned<T[]>): Sequence<T> { let rest = move(items); while (rest.len() !== 0) { const item = rest.pop(); if (item !== null) { yield move(item); } } }
function* pairs<A, B>(a: owned<A>, b: owned<B>, n: owned<uint32>): Sequence<uint32> { let i: uint32 = 0; while (i < n) { yield i; i += 1; } }
function first<T>(items: owned<Sequence<T>>): T | null { for (const item of move(items)) { return move(item); } return null; }
export function main(): void {
    const log = new Arc<Atomic<int32>>(new Atomic<int32>(0));
    for (const x of two<Mark>(new Mark(log), new Mark(log))) { break; }
    if (log.value.load() !== 2) throw new Error("two");
    { const x = first<Mark>(all<Mark>([new Mark(log), new Mark(log), new Mark(log)])); if (x === null) throw new Error("first"); }
    if (log.value.load() !== 5) throw new Error("all");
    let n: uint32 = 0;
    for (const i of pairs<Mark, string>(new Mark(log), "a", 3)) { n += i; }
    for (const i of pairs<int32, int32>(1, 2, 4)) { n += i; }
    if (n !== 9 || log.value.load() !== 6) throw new Error("pairs");
    if ((first<string>(two<string>("a", "b")) ?? "") !== "a" || (first<int32>(all<int32>([7])) ?? 0) !== 7) throw new Error("plain");
}
`);
    assert.match(code, /static Cursor<T> Two<T, TItems>/);
});

test("a union with a parameter has one struct for all applications", () => {
    const code =
        run(`class Ok<T> { value: origins<T, value>; constructor(value: owned<T>) { this.value = move(value); } }
class Bad { text: string; constructor(text: owned<string>) { this.text = move(text); } }
type Result<T> = Ok<T> | Bad;
function make<T>(x: owned<T>, good: boolean): Result<T> { return good ? new Ok<T>(move(x)) : new Bad("bad"); }
function size<T>(r: Result<T>): uint32 { return is<Bad>(r) ? 1 : 2; }
class Node<T> { value: origins<T, value>; kids: origins<Node<T>[], kids>; constructor(value: owned<T>, kids: owned<Node<T>[]>) { this.value = move(value); this.kids = move(kids); } }
function depth<T>(n: Node<T>): uint32 { let c: uint32 = 1; for (const k of n.kids) { c += depth<T>(k); } return c; }
class Grid<T> { rows: T[][]; constructor() { this.rows = []; } add(this: mut<Grid<T>>, row: owned<T[]>): void { this.rows.push(move(row)); } count(): uint32 { let n: uint32 = 0; for (const row of this.rows) { n += row.len(); } return n; } }
export function main(): void {
    if (size<string>(make<string>("a", true)) !== 2 || size<int32>(make<int32>(1, false)) !== 1) throw new Error("size");
    const list = new Node<string>("a", [new Node<string>("b", []), new Node<string>("c", [])]);
    const numbers = new Node<int32>(1, []);
    if (depth<string>(list) !== 3 || depth<int32>(numbers) !== 1) throw new Error("depth");
    let g = new Grid<string>(); g.add(["a", "b"]); g.add([]);
    let h = new Grid<int32>(); h.add([1, 2, 3]);
    if (g.count() !== 2 || h.count() !== 3) throw new Error("grid");
}
`);
    assert.equal(code.match(/internal struct Result\b/g)?.length, 1);
    assert.doesNotMatch(code, /Ok_string/);
});

test("a value of a parameter type changes through a loan", () => {
    run(`import { Map } from "common:collections";
function swap<T>(a: mut<T>, b: owned<T>): void { a = move(b); }
function put<T>(items: mut<T[]>, i: uint32, x: owned<T>): void { items[i] = move(x); }
function pick<T>(a: T, b: T, left: boolean): borrow<T, a | b> { return left ? a : b; }
class Slot<T> { value: T | null; constructor() { this.value = null; } set(this: mut<Slot<T>>, x: owned<T>): void { this.value = move(x); } has(): boolean { return this.value !== null; } clear(this: mut<Slot<T>>): void { this.value = null; } }
class Pair<A, B> { a: origins<A, a>; b: origins<B, b>; constructor(a: owned<A>, b: owned<B>) { this.a = move(a); this.b = move(b); } }
function turn<A, B>(a: owned<A>, b: owned<B>): origins<Pair<B, A>, a | b> { return new Pair<B, A>(move(b), move(a)); }
export function main(): void {
    let s = "a"; swap<string>(s, "b"); let n: int32 = 1; swap<int32>(n, 2);
    if (s !== "b" || n !== 2) throw new Error("swap");
    let xs: string[] = ["a", "b"]; put<string>(xs, 1, "c"); let ns: int32[] = [1, 2]; put<int32>(ns, 0, 9);
    if (xs[1] !== "c" || ns[0] !== 9) throw new Error("put");
    if (pick<string>(s, xs[1], false) !== "c" || pick<int32>(n, ns[0], true) !== 2) throw new Error("pick");
    let slot = new Slot<int32>(); slot.set(0); if (!slot.has()) throw new Error("slot"); slot.clear(); if (slot.has()) throw new Error("clear");
    let text = new Slot<string>(); text.set(""); if (!text.has()) throw new Error("text slot");
    const q = turn<int32, string>(1, "x");
    if (q.a !== "x" || q.b !== 1) throw new Error("flip");
    let m = new Map<string, Pair<int32, string>>(); m.set("k", new Pair<int32, string>(3, "v"));
    const got = m.get("k"); if (got === null || got.a !== 3) throw new Error("map");
}
`);
});

test("closures, methods with parameters of their own and interfaces serve several types", () => {
    run(`interface Shape { area(): int32; }
class Square implements Shape { side: int32; constructor(side: int32) { this.side = side; } area(): int32 { return this.side * this.side; } }
class Flat implements Shape { constructor() {} area(): int32 { return 0; } }
function sum<S extends Shape>(items: S[]): int32 { let n: int32 = 0; for (const s of items) { n += s.area(); } return n; }
class Bag<T> {
    items: T[];
    constructor() { this.items = []; }
    add(this: mut<Bag<T>>, x: owned<T>): void { this.items.push(move(x)); }
    count(test: (x: T) => boolean): uint32 { let n: uint32 = 0; for (const x of this.items) { if (test(x)) { n += 1; } } return n; }
    fold<U>(start: owned<U>, step: (total: U, x: T) => origins<U, never>): origins<U, never> { let total: U = move(start); for (const x of this.items) { total = step(total, x); } return move(total); }
}
function over<T>(bag: Bag<T>, limit: uint32): boolean { const few = (n: uint32) => n < limit; return few(bag.items.len()); }
async function pause(): Task<void> { }
async function run<T>(bag: owned<Bag<T>>, test: owned<(x: T) => boolean>): Task<uint32> { await pause(); return bag.count(test); }
export async function main(): Task<void> {
    const squares: Square[] = [new Square(2), new Square(3)];
    const flats: Flat[] = [new Flat()];
    if (sum<Square>(squares) !== 13 || sum<Flat>(flats) !== 0) throw new Error("sum");
    let words = new Bag<string>(); words.add("a"); words.add("b"); words.add("a");
    let numbers = new Bag<int32>(); numbers.add(1); numbers.add(2);
    if (words.count(x => x === "a") !== 2 || numbers.count(x => x > 1) !== 1) throw new Error("count");
    if (words.fold<string>("", (t, x) => t + x) !== "aba" || numbers.fold<int32>(1, (t, x) => t + x) !== 4) throw new Error("fold");
    if (!over<string>(words, 4) || over<int32>(numbers, 2)) throw new Error("over");
    if (await run<string>(move(words), x => x === "b") !== 1 || await run<int32>(move(numbers), x => x > 0) !== 2) throw new Error("run");
}
`);
});

test("a field with a type function ends through its policy", () => {
    run(`import { typefn } from "lang:comptime";
import { drop } from "lang:classes";
import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class Mark { log: Arc<Atomic<int32>>; constructor(log: Arc<Atomic<int32>>) { this.log = log.clone(); } @drop end(this: mut<Mark>): void { this.log.value.store(this.log.value.load() + 1); } }
class One<T> { value: T; constructor(value: owned<T>) { this.value = move(value); } }
class Many<T> { values: T[]; constructor() { this.values = []; } }
class Both<F extends typefn<1>, T> { first: origins<F<T>, first>; second: origins<F<int32>, second>; constructor(first: owned<F<T>>, second: owned<F<int32>>) { this.first = move(first); this.second = move(second); } }
function both<F extends typefn<1>, T>(a: owned<F<T>>, b: owned<F<int32>>): uint32 { const x = new Both<F, T>(move(a), move(b)); return 2; }
export function main(): void {
    const log = new Arc<Atomic<int32>>(new Atomic<int32>(0));
    { const a = new Both<One, Mark>(new One<Mark>(new Mark(log)), new One<int32>(5)); if (a.second.value !== 5) throw new Error("one"); }
    if (log.value.load() !== 1) throw new Error("first end");
    let many = new Many<Mark>();
    many.values.push(new Mark(log));
    many.values.push(new Mark(log));
    if (both<Many, Mark>(move(many), new Many<int32>()) !== 2) throw new Error("both");
    if (log.value.load() !== 3) throw new Error("second end");
    if (both<One, string>(new One<string>("a"), new One<int32>(1)) !== 2) throw new Error("text");
}
`);
});

test("functions as values in generic classes give their own results", () => {
    run(`import { Map, Set } from "common:collections";
function width(x: string): uint32 { return x === "abc" ? 3 : x === "a" ? 1 : 2; }
class Maker<T, U> { make: (x: T) => origins<U, never>; constructor(make: owned<(x: T) => origins<U, never>>) { this.make = move(make); } run(x: T): origins<U, never> { return this.make(x); } }
function apply<T, U>(x: T, f: (x: T) => origins<U, never>): origins<U, never> { return f(x); }
function collect<T, U>(items: T[], f: (x: T) => origins<U, never>): origins<U[], never> { let out: U[] = []; for (const item of items) { out.push(f(item)); } return move(out); }
export function main(): void {
    const size = new Maker<string, uint32>(x => width(x));
    const next = new Maker<int32, int32>(x => x + 1);
    if (size.run("abc") !== 3 || next.run(4) !== 5) throw new Error("maker");
    if (apply<int32, string>(1, x => x === 1 ? "one" : "more") !== "one" || apply<string, uint32>("ab", x => width(x)) !== 2) throw new Error("apply");
    const words: string[] = ["a", "bb"];
    const sizes = collect<string, uint32>(words, x => width(x));
    const numbers: int32[] = [1, 2];
    const names = collect<int32, string>(numbers, x => x === 1 ? "a" : "b");
    if (sizes[1] !== 2 || names[1] !== "b") throw new Error("collect");
    let m = new Map<string, int32[]>();
    m.set("a", [1, 2]);
    const got = m.get("a");
    if (got === null || got.len() !== 2) throw new Error("map");
}
`);
});

test("maps, sets and handles in generic classes", () => {
    run(`import { Map, Set, type Key } from "common:collections";
import { Rc } from "common:rc";
class Cache<V> { rows: Map<string, V[]>; seen: Set<string>; constructor() { this.rows = new Map<string, V[]>(); this.seen = new Set<string>(); }
    add(this: mut<Cache<V>>, key: string, value: owned<V>): void { if (this.seen.insert(key)) { this.rows.set(key, []); } this.rows[key].push(move(value)); }
    size(key: string): uint32 { const row = this.rows.get(key); return row === null ? 0 : row.len(); }
    drop(this: mut<Cache<V>>, key: string): boolean { return this.rows.remove(key) !== null; }
}
class Shared<T> { at: Rc<T[]>; constructor() { this.at = new Rc<T[]>([]); } other(): Rc<T[]> { return this.at.clone(); } count(): uint32 { return this.at.value.len(); } }
class Both<A, B extends Key> { left: Map<B, A>; constructor() { this.left = new Map<B, A>(); } put(this: mut<Both<A, B>>, a: owned<A>, b: owned<B>): uint32 { this.left.set(move(b), move(a)); return this.left.len(); } }
function total<V>(c: Cache<V>, keys: string[]): uint32 { let n: uint32 = 0; for (const k of keys) { n += c.size(k); } return n; }
export function main(): void {
    let a = new Cache<string>(); a.add("x", "1"); a.add("x", "2"); a.add("y", "3");
    let b = new Cache<int32>(); b.add("x", 1);
    const keys: string[] = ["x", "y", "z"];
    if (total<string>(a, keys) !== 3 || total<int32>(b, keys) !== 1) throw new Error("total");
    if (!a.drop("x") || a.drop("x") || a.size("x") !== 0) throw new Error("drop");
    const s = new Shared<string>(); const t = s.other(); if (s.count() !== 0 || t.value.len() !== 0) throw new Error("shared");
    let p = new Both<string[], int32>(); let q = new Both<int32, string>(); if (p.put(["a"], 1) + q.put(1, "a") !== 2) throw new Error("both");
    const n = new Shared<int32>(); if (n.count() !== 0) throw new Error("numbers");
}
`);
});
