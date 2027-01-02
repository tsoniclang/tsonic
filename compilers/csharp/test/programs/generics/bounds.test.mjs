import assert from "node:assert/strict";
import test from "node:test";
import { run } from "../../support/generated-program.mjs";

// The number of written functions with this name, in every form that the writer gives them.
function bodies(code, name) {
    return code.match(new RegExp(`static [^\n(]* ${name}\\w*(<[^>\n]*>)?\\(`, "g"))?.length ?? 0;
}

test("a bound that names other parameters keeps one body", () => {
    const code = run(`// An interface with parameters that the calling function names.
class Facts<K, V> { keys: origins<K[], keys>; values: origins<V[], values>; constructor(keys: owned<K[]>, values: owned<V[]>) { this.keys = move(keys); this.values = move(values); } count(): uint32 { return this.keys.len(); } add(this: mut<Facts<K, V>>, k: owned<K>, v: owned<V>): void { this.keys.push(move(k)); this.values.push(move(v)); } }
interface Rule<K, V> { take(this: mut<this>, facts: mut<Facts<K, V>>, n: uint32): boolean; }
interface Merge<K, V> { merge(key: K, left: mut<V>, right: V): boolean; first(key: owned<K>): uint32; }
class Count implements Rule<uint32, string>, Merge<uint32, string> {
    calls: uint32; constructor() { this.calls = 0; }
    take(this: mut<Count>, facts: mut<Facts<uint32, string>>, n: uint32): boolean { this.calls += 1; facts.add(n, \`v\${n}\`); return facts.count() < 3; }
    merge(key: uint32, left: mut<string>, right: string): boolean { if (left === right) { return false; } left = \`\${left}\${right}\${key}\`; return true; }
    first(key: owned<uint32>): uint32 { return key + 1; }
}
class Point { x: int32; constructor(x: int32) { this.x = x; } }
class Long implements Rule<string, Point>, Merge<string, Point> {
    text: string; constructor() { this.text = ""; }
    take(this: mut<Long>, facts: mut<Facts<string, Point>>, n: uint32): boolean { this.text = \`\${this.text}\${n}\`; facts.add(\`k\${n}\`, new Point(int32(n))); return facts.count() < 2; }
    merge(key: string, left: mut<Point>, right: Point): boolean { left.x += right.x; return key === "k"; }
    first(key: owned<string>): uint32 { return key === "k" ? 8 : 9; }
}
function run<K, V, R extends Rule<K, V> & Merge<K, V>>(rule: mut<R>, facts: mut<Facts<K, V>>): uint32 { let n: uint32 = 0; while (rule.take(facts, n)) { n += 1; } return n; }
function outer<A, B, Q extends Rule<A, B> & Merge<A, B>>(rule: mut<Q>, facts: mut<Facts<A, B>>, key: owned<A>): uint32 { const n = run<A, B, Q>(rule, facts); return n + rule.first(move(key)); }
function join<K, V, R extends Merge<K, V>>(rule: R, key: K, left: mut<V>, right: V): boolean { return rule.merge(key, left, right); }
class Walk<K, V, R extends Rule<K, V>> { rule: origins<R, rule>; facts: origins<Facts<K, V>, facts>; constructor(rule: owned<R>, facts: owned<Facts<K, V>>) { this.rule = move(rule); this.facts = move(facts); } step(this: mut<Walk<K, V, R>>): boolean { return this.rule.take(this.facts, 5); } }
export function main(): void {
    let c = new Count(); let a = new Facts<uint32, string>([], []);
    if (outer<uint32, string, Count>(c, a, 4) !== 7 || a.count() !== 3 || c.calls !== 3) { throw new Error("count"); }
    let l = new Long(); let b = new Facts<string, Point>([], []);
    if (outer<string, Point, Long>(l, b, "k") !== 9 || l.text !== "01") { throw new Error("long"); }
    let s = "a"; if (!join<uint32, string, Count>(c, 3, s, "b") || s !== "ab3") { throw new Error("join"); }
    let p = new Point(1); const q = new Point(4); if (!join<string, Point, Long>(l, "k", p, q) || p.x !== 5) { throw new Error("join point"); }
    let w = new Walk<uint32, string, Count>(new Count(), new Facts<uint32, string>([], [])); if (!w.step() || w.facts.count() !== 1) { throw new Error("walk"); }
    let v = new Walk<string, Point, Long>(new Long(), new Facts<string, Point>([], [])); if (!v.step() || v.facts.count() !== 1) { throw new Error("walk long"); }
}
`);
    for (const name of ["Run", "Outer", "Join"]) {
        assert.equal(bodies(code, name), 1, name);
    }
    assert.match(code, /interface TakeItems<R, K, V, KItems, VItems>/);
});

test("a bound can name closed types, its own type and the parameters of a second bound", () => {
    const code =
        run(`// A partly closed interface, the own type as an argument, a parameter of a bound behind a second bound, and V | null.
interface Rule<K, V> { take(key: K, value: V): uint32; }
interface Equal<T> { same(other: T): boolean; }
class Id implements Equal<Id> { n: uint32; constructor(n: uint32) { this.n = n; } same(other: Id): boolean { return this.n === other.n; } }
class Tag implements Equal<Tag> { s: string; constructor(s: owned<string>) { this.s = move(s); } same(other: Tag): boolean { return this.s === other.s; } }

class B implements Rule<Id, uint32> { constructor() {} take(key: Id, value: uint32): uint32 { return key.n * value; } }
class C implements Rule<Id, string> { constructor() {} take(key: Id, value: string): uint32 { return value === "x" ? key.n : 0; } }
function part<K, R extends Rule<K, uint32>>(rule: R, key: K): uint32 { return rule.take(key, 10); }
function full<K, V, R extends Rule<K, V>>(rule: R, key: K, value: V): uint32 { return rule.take(key, value); }
function half<K, R extends Rule<K, uint32>>(rule: R, key: K): uint32 { return full<K, uint32, R>(rule, key, 3); }
function same<T extends Equal<T>>(a: T, b: T): boolean { return a.same(b); }
export function main(): void {
    const id = new Id(4);
    if (part<Id, B>(new B(), id) !== 40 || half<Id, B>(new B(), id) !== 12) { throw new Error("part"); }
    if (full<Id, string, C>(new C(), id, "x") !== 4 || full<Id, uint32, B>(new B(), id, 2) !== 8) { throw new Error("full"); }
    if (!same<Id>(id, new Id(4)) || same<Tag>(new Tag("a"), new Tag("b"))) { throw new Error("same"); }
}
`);
    for (const name of ["Part", "Half"]) {
        assert.equal(bodies(code, name), 1, name);
    }
});

test("a shared owner of a value with a task has the bodies of every other shared owner", () => {
    const code = run(`import { Rc } from "common:rc";
class Plain { value: uint32; constructor(value: uint32) { this.value = value; } }
async function later(n: uint32): Task<uint32> { return n; }
class Busy { work: Task<uint32> | null; constructor(work: owned<Task<uint32>>) { this.work = move(work); } }
interface Sink { put(): uint32; }
class One implements Sink { constructor() {} put(): uint32 { return 1; } }
class Holder { readonly sink: Sink; constructor(sink: owned<Sink>) { this.sink = move(sink); } }
export async function main(): Task<void> {
    const a = new Rc<Plain>(new Plain(1)); const b = new Rc<string>("x");
    const c = new Rc<Busy>(new Busy(later(4)));
    const d = new Rc<Holder>(new Holder(new One()));
    if (a.value.value + d.value.sink.put() !== 2 || b.value !== "x") { throw new Error("rc"); }
}
`);
    assert.equal(code.match(/^ {4}internal Ticket\(/gm).length, 1);
    assert.equal(code.match(/^ {4}internal Rc\(T value\)/gm).length, 1);
});
