import assert from "node:assert/strict";
import test from "node:test";
import { run } from "../../support/generated-program.mjs";

test("a wait for an optional result gives null or the value", () => {
    run(`async function pause(): Task<void> { }
async function look(n: int32): Task<string | null> { await pause(); return n === 0 ? null : "x"; }
async function count(n: int32): Task<int32 | null> { await pause(); return n === 0 ? null : n; }
export async function main(): Task<void> {
    if ((await look(1) ?? "") !== "x" || (await count(2) ?? 0) !== 2) throw new Error("a");
    const t = await look(0);
    if (t !== null) throw new Error("b");
}
`);
});

test("values of a generic function live across a wait", () => {
    const code = run(`async function pause(): Task<void> { }
class Cell<T> { value: T; count: int32; constructor(value: owned<T>) { this.value = move(value); this.count = 0; } bump(this: mut<Cell<T>>): int32 { this.count += 1; return this.count; } }
async function twice<T>(value: owned<T>): Task<int32> { let cell = new Cell<T>(move(value)); cell.bump(); await pause(); return cell.bump(); }
async function choose<T>(a: owned<T | null>, b: owned<T>): Task<T> { const x = move(a); await pause(); return move(x) ?? move(b); }
async function pass<T>(items: owned<T[]>): Task<T[]> { await pause(); return move(items); }
export async function main(): Task<void> {
    if (await twice<string>("a") !== 2 || await twice<int32>(4) !== 2) throw new Error("twice");
    let cell = new Cell<string>("x");
    if (cell.bump() !== 1) throw new Error("touch");
    if (await choose<int32>(null, 3) !== 3 || await choose<int32>(2, 3) !== 2 || await choose<string>(null, "b") !== "b") throw new Error("choose");
    const items = await pass<string>(["a", "b"]);
    const numbers = await pass<int32>([1, 2, 3]);
    if (items.len() !== 2 || numbers.len() !== 3) throw new Error("pass");
}
`);
    assert.match(code, /static Job<T, TItems> Choose<T, TItems>/);
});

test("an asynchronous generator and a field with a task serve several types", () => {
    const code = run(`import { AsyncSequence } from "lang:sequences";
async function pause(): Task<void> { }
async function* slow<T>(a: owned<T>, b: owned<T>): AsyncSequence<T> { yield move(a); await pause(); yield move(b); }
async function last<T>(items: owned<AsyncSequence<T>>): Task<T | null> { let out: T | null = null; for await (const item of move(items)) { out = move(item); } return move(out); }
class Queue<T> { items: T[]; waiting: Task<T> | null; constructor() { this.items = []; this.waiting = null; } put(this: mut<Queue<T>>, x: owned<T>): void { this.items.push(move(x)); } wait(this: mut<Queue<T>>, t: owned<Task<T>>): void { this.waiting = move(t); } }
async function give<T>(x: owned<T>): Task<T> { await pause(); return move(x); }
async function both<A, B>(a: owned<Task<A>>, b: owned<Task<B>>): Task<B> { const x = await move(a); return await move(b); }
export async function main(): Task<void> {
    if ((await last<string>(slow<string>("a", "b")) ?? "") !== "b" || (await last<int32>(slow<int32>(1, 2)) ?? 0) !== 2) throw new Error("last");
    let q = new Queue<string>();
    q.put("x"); q.wait(give<string>("y"));
    let p = new Queue<int32>();
    p.put(1); p.wait(give<int32>(2)); p.wait(give<int32>(3));
    if (q.items.len() !== 1 || p.items.len() !== 1) throw new Error("queue");
    if (await both<string, int32>(give<string>("a"), give<int32>(4)) !== 4 || await both<int32, string>(give<int32>(1), give<string>("z")) !== "z") throw new Error("both");
}
`);
    assert.match(code, /static Cursor<T> Slow<T, TItems>/);
});

test("a function hands the executor only to the types that need it", () => {
    run(`async function pause(): Task<void> { }
async function later(n: int32): Task<int32> { await pause(); return n; }
class Job { n: int32; work: Task<int32>; constructor(n: int32) { this.n = n; this.work = later(n); } }
class Row<T> { value: T; next: uint32; constructor(value: owned<T>) { this.value = move(value); this.next = 0; } }
class Table<T> {
    rows: Row<T>[];
    constructor() { this.rows = []; }
    add(this: mut<Table<T>>, value: owned<T>): void { this.rows.push(new Row<T>(move(value))); }
    clear(this: mut<Table<T>>): void { this.rows = []; }
}
function retire<T>(value: owned<T>, keep: boolean): uint32 { const row = new Row<T>(move(value)); return keep ? row.next : 1; }
function fill<T>(a: owned<T>, b: owned<T>): uint32 { let t = new Table<T>(); t.add(move(a)); t.add(move(b)); const n = t.rows.len(); t.clear(); return n; }
export async function main(): Task<void> {
    if (retire<int32>(1, false) !== 1 || retire<string>("a", true) !== 0 || retire<Job>(new Job(1), false) !== 1) throw new Error("retire");
    if (fill<int32>(1, 2) !== 2 || fill<string>("a", "b") !== 2 || fill<Job>(new Job(1), new Job(2)) !== 2) throw new Error("fill");
    await pause();
}
`);
});

test("errors and early exits end the values of a generic function once", () => {
    run(`import { drop } from "lang:classes";
import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class Mark { log: Arc<Atomic<int32>>; constructor(log: Arc<Atomic<int32>>) { this.log = log.clone(); } @drop end(this: mut<Mark>): void { this.log.value.store(this.log.value.load() + 1); } }
function use<T>(x: owned<T>, mode: int32): int32 { const own = move(x); if (mode === 0) { return 1; } if (mode === 1) { throw new Error("mode"); } return 2; }
function caught<T>(x: owned<T>): int32 { try { return use<T>(move(x), 1); } catch { return 5; } }
function loop<T>(items: owned<T[]>, stop: uint32): uint32 { let rest = move(items); let n: uint32 = 0; while (rest.len() !== 0) { const x = rest.pop(); n += 1; if (n === stop) { break; } } return n; }
function swap<T>(x: mut<T>, y: owned<T>): origins<T, x | y> { return replace(x, move(y)); }
import { replace } from "lang:storage";
async function pause(): Task<void> { }
async function slow<T>(x: owned<T>, fail: boolean): Task<int32> { const own = move(x); await pause(); if (fail) { throw new Error("slow"); } return 3; }
export async function main(): Task<void> {
    const log = new Arc<Atomic<int32>>(new Atomic<int32>(0));
    if (use<Mark>(new Mark(log), 0) !== 1 || use<Mark>(new Mark(log), 2) !== 2 || use<int32>(1, 0) !== 1) throw new Error("use");
    if (log.value.load() !== 2) throw new Error("use ends");
    if (caught<Mark>(new Mark(log)) !== 5 || caught<string>("a") !== 5 || log.value.load() !== 3) throw new Error("caught");
    if (loop<Mark>([new Mark(log), new Mark(log), new Mark(log)], 2) !== 2 || log.value.load() !== 6) throw new Error("loop");
    if (loop<int32>([1, 2], 9) !== 2) throw new Error("loop numbers");
    let m = new Mark(log); { const old = swap<Mark>(m, new Mark(log)); } if (log.value.load() !== 7) throw new Error("swap");
    let s = "a"; if (swap<string>(s, "b") !== "a" || s !== "b") throw new Error("swap text");
    if (await slow<Mark>(new Mark(log), false) !== 3 || log.value.load() !== 8) throw new Error("slow");
    try { const n = await slow<Mark>(new Mark(log), true); throw new Error("none"); } catch (e) { if (log.value.load() !== 9) { throw new Error("slow end"); } }
    if (await slow<int32>(1, false) !== 3) throw new Error("slow number");
}
`);
});

test("optional results keep null and zero apart in every position", () => {
    run(`import { Map } from "common:collections";
async function pause(): Task<void> { }
class Rec { name: string; note: string | null; size: int32 | null; constructor(name: string, note: owned<string | null>, size: int32 | null) { this.name = name; this.note = move(note); this.size = size; } }
async function rec(n: int32): Task<Rec | null> { await pause(); return n === 0 ? null : new Rec("r", "n", n); }
async function flag(n: int32): Task<boolean | null> { await pause(); return n === 0 ? null : n > 1; }
function maybe(n: int32): int32 | null { return n > 0 ? n : null; }
function word(n: int32): string | null { return n > 0 ? "w" : null; }
function keep<T>(x: owned<T | null>, other: owned<T>): origins<T, x | other> { return move(x) ?? move(other); }
function wrap<T>(x: owned<T>, yes: boolean): T | null { return yes ? move(x) : null; }
export async function main(): Task<void> {
    const r = await rec(2);
    if (r === null || (r.note ?? "") !== "n" || (r.size ?? 0) !== 2) throw new Error("rec");
    if (await rec(0) !== null) throw new Error("none");
    const f = await flag(2); if (f === null || !f) throw new Error("flag");
    if ((maybe(0) ?? 7) !== 7 || (word(0) ?? "z") !== "z" || (maybe(3) ?? 7) !== 3) throw new Error("plain");
    if (keep<int32>(maybe(0), 4) !== 4 || keep<string>(word(1), "q") !== "w") throw new Error("keep");
    if ((wrap<int32>(0, true) ?? 9) !== 0 || wrap<int32>(0, false) !== null || (wrap<string>("", true) ?? "x") !== "") throw new Error("wrap");
    let m = new Map<string, int32 | null>(); m.set("a", null); m.set("b", 0);
    if (!m.containsKey("a") || m.len() !== 2) throw new Error("map");
    const xs: (int32 | null)[] = [null, 1]; if (xs[0] !== null || (xs[1] ?? 0) !== 1) throw new Error("list");
    const ts: (string | null)[] = ["a", null]; if ((ts[0] ?? "") !== "a" || ts[1] !== null) throw new Error("texts");
}
`);
});
