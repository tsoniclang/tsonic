import assert from "node:assert/strict";
import test from "node:test";
import { run } from "../../support/generated-program.mjs";

test("an absent read, a present default and a present null stay apart through several calls", () => {
    const code = run(`import { Map, type Key } from "common:collections";
import { NonNull } from "lang:capabilities";
class Box<T> {
    item: T | null;
    constructor(item: owned<T | null>) { this.item = move(item); }
    read(): borrow<T | null, this> { return this.item; }
}
class Pair { a: uint64; b: uint64; c: uint64; constructor() { this.a = 0; this.b = 0; this.c = 0; } }
function find<K extends Key, V extends NonNull>(map: Map<K, V>, key: K): borrow<V | null, map> { return map.get(key); }
function again<K extends Key, V extends NonNull>(map: Map<K, V>, key: K): borrow<V | null, map> { return find<K, V>(map, key); }
function has<T>(box: Box<T>): boolean { const item = box.read(); return item !== null; }
export function main(): void {
    let counts = new Map<string, int32>();
    counts.set("zero", 0);
    if ((again(counts, "zero") ?? 9) !== 0) throw new Error("default");
    if (again(counts, "none") !== null) throw new Error("absent");
    let texts = new Map<int32, string>();
    texts.set(1, "");
    if ((again(texts, 1) ?? "no") !== "" || again(texts, 2) !== null) throw new Error("text");
    let pairs = new Map<int32, Pair>();
    pairs.set(0, new Pair());
    const pair = again(pairs, 0);
    if (pair === null || pair.c !== 0 || again(pairs, 1) !== null) throw new Error("struct");
    if (!has(new Box<int32>(0)) || has(new Box<int32>(null))) throw new Error("number");
    if (!has(new Box<string>("")) || has(new Box<string>(null))) throw new Error("string");
    if (!has(new Box<Pair>(new Pair())) || has(new Box<Pair>(null))) throw new Error("pair");
}`);
    assert.equal([...code.matchAll(/\bstruct Box(?:_\d+)?</g)].length, 1);
});

test("the value of an optional type parameter ends once after it was taken or replaced", () => {
    run(`import { Rc } from "common:rc";
import { Cell } from "common:cell";
import { drop } from "lang:classes";
class Mark {
    ends: Rc<Cell<int32>>; by: int32;
    constructor(ends: owned<Rc<Cell<int32>>>, by: int32) { this.ends = move(ends); this.by = by; }
    @drop end(this: mut<Mark>): void { this.ends.value.set(this.ends.value.get() + this.by); }
}
class Slot<T> {
    item: T | null;
    constructor(item: owned<T | null>) { this.item = move(item); }
    put(this: mut<this>, item: owned<T | null>): void { this.item = move(item); }
}
export function main(): void {
    const ends = new Rc<Cell<int32>>(new Cell<int32>(0));
    {
        let slot = new Slot<Mark>(new Mark(ends.clone(), 1));
        slot.put(new Mark(ends.clone(), 10));
        if (ends.value.get() !== 1) throw new Error("first");
        slot.put(null);
        if (ends.value.get() !== 11) throw new Error("second");
        slot.put(new Mark(ends.clone(), 100));
        let empty = new Slot<Mark>(null);
        let text = new Slot<string>("x");
        text.put(null);
    }
    if (ends.value.get() !== 111) throw new Error("all");
}`);
});

test("a null argument reaches a wider union as null and a value keeps its alternative", () => {
    run(`class Pair { a: uint64; b: uint64; constructor() { this.a = 3; this.b = 4; } }
class More { pair: Pair; c: uint8; constructor() { this.pair = new Pair(); this.c = 5; } }
type Target = Pair | More | null;
function isPair(x: Target): boolean { return is<Pair>(x); }
function isMore(x: Target): boolean { return is<More>(x); }
function small(x: Pair | null): boolean { return isPair(x); }
function big(x: More | null): boolean { return isMore(x); }
function kind<T>(value: T, part: Target): int32 { return is<Pair>(part) ? 1 : part === null ? 0 : 2; }
export function main(): void {
    const a: Pair | null = new Pair();
    const b: More | null = new More();
    if (!small(a) || !big(b) || small(null) || big(null)) throw new Error("width");
    const whole: Target = new Pair();
    if (kind<boolean>(true, whole) !== 1 || kind<int32>(1, null) !== 0) throw new Error("open");
}`);
});

test("values that wait for a task end with the executor of their caller", () => {
    run(`import { Rc } from "common:rc";
import { Cell } from "common:cell";
import { Map } from "common:collections";
import { drop } from "lang:classes";
async function later(n: int32, ends: owned<Rc<Cell<int32>>>): Task<int32> {
    try { return n; } finally { ends.value.set(ends.value.get() + 1); }
}
class Mark {
    ends: Rc<Cell<int32>>;
    constructor(ends: owned<Rc<Cell<int32>>>) { this.ends = move(ends); }
    @drop end(this: mut<Mark>): void { this.ends.value.set(this.ends.value.get() + 10); }
}
class Job {
    mark: Mark; work: Task<int32>;
    constructor(mark: owned<Mark>, work: owned<Task<int32>>) { this.mark = move(mark); this.work = move(work); }
}
class Waiting<T> {
    value: origins<T, value>; more: origins<T[], value | other>; other: origins<T | null, other>; work: Task<int32>;
    constructor(value: owned<T>, other: owned<T | null>, work: owned<Task<int32>>) {
        this.value = move(value); this.more = []; this.other = move(other); this.work = move(work);
    }
}
function job(ends: Rc<Cell<int32>>, n: int32): Job { return new Job(new Mark(ends.clone()), later(n, ends.clone())); }
async function use(ends: owned<Rc<Cell<int32>>>): Task<void> {
    const text = new Waiting<string>("x", null, later(1, ends.clone()));
    let jobs = new Waiting<Job>(job(ends, 2), job(ends, 3), later(4, ends.clone()));
    jobs.more.push(job(ends, 5));
    let table = new Map<int32, Waiting<Job>>();
    table.set(1, new Waiting<Job>(job(ends, 6), null, later(7, ends.clone())));
    if (text.value !== "x" || jobs.more.len() !== 1 || table.len() !== 1) throw new Error("values");
}
export async function main(): Task<void> {
    const ends = new Rc<Cell<int32>>(new Cell<int32>(0));
    await use(ends.clone());
    if (ends.value.get() !== 47) throw new Error(\`ends \${ends.value.get()}\`);
}`);
});

test("a shared lock, a weak handle and a known callback need no warning of the C# compiler", () => {
    run(`import { Arc } from "common:arc";
import { Mutex } from "common:mutex";
import { Rc } from "common:rc";
import { Map, Set } from "common:collections";
function twice(n: int32): int32 { return n + n; }
function use(f: (n: int32) => int32, v: int32): int32 { return f(v); }
async function next(n: int32): Task<int32> { return n + 1; }
export async function main(): Task<void> {
    if (use(twice, 6) !== 12) throw new Error("known");
    if (await next(6) !== 7) throw new Error("wait");
    const lock = new Arc<Mutex<string[]>>(new Mutex<string[]>([]));
    const other = lock.clone();
    { let guard = other.value.lock(); guard.value.push("a"); }
    const a = new Rc<string>("x");
    const weak = a.downgrade();
    let names = new Map<string, uint32>();
    names.set("a", 4);
    let seen = new Set<uint32>();
    seen.insert(5);
    for (const row of names) { if (row.value !== 4) throw new Error("row"); }
    if (!seen.contains(5) || names.len() !== 1) throw new Error("rows");
}`);
});

test("a failing worker with a plain result reports its error at the join", () => {
    run(`import { spawn } from "common:threads";
function failWorker(): int32 { throw new Error("worker line"); }
export function main(): void {
    const job = spawn<int32>(failWorker);
    try { move(job).join(); } catch (error) {
        if (error.message === "worker line") return;
        throw move(error);
    }
    throw new Error("missing failure");
}`);
});

test("containers of equal and of different type parameters reach the same body", () => {
    const code = run(`import { Map, type Key } from "common:collections";
import { Clone } from "lang:capabilities";
function put<K extends Key, V>(map: mut<Map<K, V>>, key: owned<K>, value: owned<V>): void { map.set(move(key), move(value)); }
function same<T extends Key & Clone>(map: mut<Map<T, T>>, x: T): void { put(map, x.clone(), x.clone()); }
function outer<A extends Key & Clone, B extends Clone>(map: mut<Map<A, B>>, a: A, b: B): void { put(map, a.clone(), b.clone()); }
export function main(): void {
    let numbers = new Map<int32, int32>();
    put(numbers, 1, 10);
    same(numbers, 2);
    outer(numbers, 3, 30);
    let names = new Map<int32, string>();
    put(names, 1, "one");
    outer(names, 2, "two");
    let words = new Map<string, string>();
    same(words, "x");
    put(words, "y", "z");
    if ((numbers.get(1) ?? 0) !== 10 || (numbers.get(2) ?? 0) !== 2 || (numbers.get(3) ?? 0) !== 30) throw new Error("numbers");
    if ((names.get(1) ?? "") !== "one" || (names.get(2) ?? "") !== "two" || names.get(3) !== null) throw new Error("names");
    if ((words.get("x") ?? "") !== "x" || (words.get("y") ?? "") !== "z") throw new Error("words");
}`);
    assert.match(code, /static void Same</);
});

test("two bounds with the same signature keep their own operations", () => {
    run(`interface Near { near(): int32; }
interface Far { far(): int32; }
class Low implements Near, Far { n: int32; constructor(n: int32) { this.n = n; } near(): int32 { return this.n; } far(): int32 { return this.n * 2; } }
class High implements Near, Far { near(): int32 { return 7; } far(): int32 { return 9; } }
function pair<T extends Near & Far>(x: T): int32 { return x.near() * 10 + x.far(); }
function back<T extends Near & Far>(x: T): int32 { return x.far() * 10 + x.near(); }
function forward<U extends Far & Near>(x: U): int32 { return pair(x) * 100 + back(x); }
export function main(): void {
    if (forward(new Low(2)) !== 2442 || forward(new High()) !== 7997) throw new Error("order");
}`);
});

test("one native operation serves several types", () => {
    run(`import { replace } from "lang:storage";
import { Clone } from "lang:capabilities";
class Mark { n: int32; constructor(n: int32) { this.n = n; } }
function change<T>(place: mut<T>, next: owned<T>): origins<T, place> { return replace(place, move(next)); }
function total<T extends int32 | float64>(a: T, b: T): T { return a + b; }
export function main(): void {
    let n: int32 = 1;
    let s = "a";
    let m = new Mark(3);
    if (change(n, 2) !== 1 || n !== 2) throw new Error("number");
    if (change(s, "b") !== "a" || s !== "b") throw new Error("text");
    if (change(m, new Mark(4)).n !== 3 || m.n !== 4) throw new Error("object");
    if (total<int32>(2147483647, 1) >= 0 || total<float64>(0.5, 0.25) !== 0.75) throw new Error("sum");
}`);
});
