import assert from "node:assert/strict";
import test from "node:test";
import { run } from "../../support/generated-program.mjs";

// An interface that only structs of the program answer needs no type argument beside the type itself.
const noPolicy = code =>
    assert.equal(/<[^<>]*(?:Above|One|Rows|Count)[^<>]*, (?:Keeps|Size|Take)[A-Z]\w*/.test(code), false);

test("a struct answers a bound itself, with a changed receiver and a counter inside", () => {
    const code = run(`import { Cell } from "common:cell";
interface Rule { keeps(n: int32): boolean; raise(this: mut<this>): void; seen(): int32; }
class Above implements Rule { limit: int32; readonly hits: Cell<int32>; constructor(limit: int32) { this.limit = limit; this.hits = new Cell<int32>(0); }
    keeps(n: int32): boolean { this.hits.set(this.hits.get() + 1); return n > this.limit; }
    raise(this: mut<Above>): void { this.limit += 1; }
    seen(): int32 { return this.hits.get(); } }
class Named implements Rule { text: string; constructor(text: owned<string>) { this.text = text; }
    keeps(n: int32): boolean { return n === 4; }
    raise(this: mut<Named>): void { this.text = \`\${this.text}!\`; }
    seen(): int32 { return this.text === "a!!" ? 2 : 0; } }
function ask<R extends Rule>(rule: mut<R>, n: int32): boolean { rule.raise(); return rule.keeps(n); }
function twice<R extends Rule>(rule: mut<R>, n: int32): boolean { const first = ask<R>(rule, n); return ask<R>(rule, n) && first; }
export function main(): void {
    let above = new Above(2);
    if (!twice<Above>(above, 5) || above.limit !== 4 || above.seen() !== 2) { throw new Error("above"); }
    let named = new Named("a");
    if (!twice<Named>(named, 4) || named.seen() !== 2) { throw new Error("named"); }
}`);
    assert.match(
        code,
        /static bool Ask<R>\(ref R rule, int n\)\s*where R : struct, (?:CompilerServices\.)?RaiseItems<R>, (?:CompilerServices\.)?KeepsItems<R>/,
    );
    assert.match(code, /internal struct Above : [^{]*KeepsItems<Above>/);
    assert.match(code, /default\(R\)\.Raise\(ref rule\)/);
    noPolicy(code);
});

test("a generic class and a class without parameters answer one interface themselves", () => {
    const code = run(`interface Size { size(): uint32; }
class One implements Size { constructor() {} size(): uint32 { return 1; } }
class Rows<T> implements Size { rows: T[]; constructor(rows: owned<T[]>) { this.rows = move(rows); } size(): uint32 { return this.rows.len(); } }
class Hold<S extends Size> { item: S; constructor(item: owned<S>) { this.item = move(item); } twice(): uint32 { return this.item.size() * 2; } }
function total<A extends Size, B extends Size>(a: A, b: B): uint32 { return a.size() + b.size(); }
export function main(): void {
    const one = new One(); const texts = new Rows<string>(["a", "b"]); const numbers = new Rows<int32>([1, 2, 3]);
    if (total<One, Rows<string>>(one, texts) !== 3 || total<Rows<int32>, One>(numbers, one) !== 4) { throw new Error("total"); }
    const hold = new Hold<Rows<string>>(new Rows<string>(["x"]));
    if (hold.twice() !== 2) { throw new Error("hold"); }
}`);
    assert.match(code, /internal struct Rows<T, \w+> : [^{]*SizeItems<Rows<T, \w+>>/);
    noPolicy(code);
});

test("each bound has the answer of its own range", () => {
    const code = run(`interface Rule<K> { take(key: K): uint32; }
class Count implements Rule<uint32> { base: uint32; constructor(base: uint32) { this.base = base; } take(key: uint32): uint32 { return key + this.base; } }
class Text implements Rule<string> { constructor() {} take(key: string): uint32 { return key === "a" ? 7 : 8; } }
interface Small { small(): boolean; }
class Both implements Rule<uint32>, Small { constructor() {} take(key: uint32): uint32 { return key; } small(): boolean { return true; } }
function wide<K, R extends Rule<K>>(rule: R, key: K): uint32 { return rule.take(key); }
function narrow<R extends Rule<uint32>>(rule: R): uint32 { return rule.take(1) + wide<uint32, R>(rule, 2); }
function small<S extends Small>(rule: S): boolean { return rule.small(); }
export function main(): void {
    if (narrow<Count>(new Count(10)) !== 23 || wide<string, Text>(new Text(), "a") !== 7) { throw new Error("rule"); }
    if (narrow<Both>(new Both()) !== 3 || !small<Both>(new Both())) { throw new Error("both"); }
}`);
    assert.match(code, /internal struct Count : [^{]*TakeItems<Count, uint>/);
    noPolicy(code);
});

test("a list made in a generic function has the type that its caller has", () => {
    run(`interface Rule { weight(): uint32; }
class Row implements Rule { n: uint32; constructor(n: uint32) { this.n = n; } weight(): uint32 { return this.n; } }
class Node implements Rule { next: Node[]; constructor(next: owned<Node[]>) { this.next = move(next); } weight(): uint32 { let n: uint32 = 1; for (const row of this.next) { n += row.weight(); } return n; } }
function keep<R extends Rule>(rule: owned<R>): R[] { return [move(rule)]; }
function total<R extends Rule>(rows: R[]): uint32 { let n: uint32 = 0; for (const row of rows) { n += row.weight(); } return n; }
export function main(): void {
    let rows = keep<Row>(new Row(3)); rows.push(new Row(4));
    if (total<Row>(rows) !== 7) { throw new Error("rows"); }
    let nodes = keep<Node>(new Node([])); nodes.push(new Node(keep<Node>(new Node([]))));
    if (total<Node>(nodes) !== 3) { throw new Error("nodes"); }
}`);
});

test("a function that only a plain class reaches still passes a value on by reference", () => {
    const code = run(`import { Cell } from "common:cell";
interface Rule<K> { take(key: K): uint32; }
class Counter { hits: Cell<uint32>; constructor() { this.hits = new Cell<uint32>(0); } }
class Plain { n: uint32; constructor(n: uint32) { this.n = n; } }
class A implements Rule<Counter> { calls: Cell<uint32>; constructor() { this.calls = new Cell<uint32>(0); } take(key: Counter): uint32 { this.calls.set(this.calls.get() + 1); key.hits.set(key.hits.get() + 1); return key.hits.get(); } }
class B implements Rule<Plain> { constructor() {} take(key: Plain): uint32 { return key.n; } }
function low<K, R extends Rule<K>>(rule: R, key: K): uint32 { return rule.take(key); }
function first<K, R extends Rule<K>>(rule: R, key: K): uint32 { return low<K, R>(rule, key) + low<K, R>(rule, key); }
function second<K, R extends Rule<K>>(rule: R, key: K): uint32 { return low<K, R>(rule, key); }
export function main(): void {
    const key = new Counter(); const a = new A();
    if (first<Counter, A>(a, key) !== 3 || key.hits.get() !== 2 || a.calls.get() !== 2) { throw new Error("cell"); }
    if (second<Plain, B>(new B(), new Plain(5)) !== 5) { throw new Error("plain"); }
}`);
    assert.match(code, /uint Take\(ref TSelf self, ref K key\)/);
    assert.match(code, /static uint Second<K, R>\(\s*ref R rule, ref K key\)/);
});
