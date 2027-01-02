import assert from "node:assert/strict";
import test from "node:test";
import { run } from "../../support/generated-program.mjs";

// The number of written functions with this name, in every form that the writer gives them.
function bodies(code, name) {
    return code.match(new RegExp(`static [^\n(]* ${name}\\w*(<[^>\n]*>)?\\(`, "g"))?.length ?? 0;
}

test("a generic class that answers for an interface has one policy", () => {
    const code = run(`// A generic function that gives a type made of its own parameter to a function with a bound.
interface Rule<K, V> { take(key: K, value: V): uint32; }
class Base implements Rule<uint32, uint32> { constructor() {} take(key: uint32, value: uint32): uint32 { return key + value; } }
class Text implements Rule<string, uint32> { constructor() {} take(key: string, value: uint32): uint32 { return value; } }
class Wrap<K, R extends Rule<K, uint32>> implements Rule<K, uint32> {
    inner: R;
    times: uint32;
    constructor(inner: owned<R>, times: uint32) { this.inner = move(inner); this.times = times; }
    take(key: K, value: uint32): uint32 { return this.inner.take(key, value) * this.times; }
}
function run<K, V, R extends Rule<K, V>>(rule: R, key: K, value: V): uint32 { return rule.take(key, value); }
function twice<K, R extends Rule<K, uint32>>(rule: owned<R>, key: K): uint32 {
    const both = new Wrap<K, R>(move(rule), 2);
    return run<K, uint32, Wrap<K, R>>(both, key, 3);
}
export function main(): void {
    if (twice<uint32, Base>(new Base(), 4) !== 14 || twice<string, Text>(new Text(), "a") !== 6) { throw new Error("t"); }
    if (run<uint32, uint32, Base>(new Base(), 1, 1) !== 2) { throw new Error("b"); }
}
`);
    assert.equal(bodies(code, "Twice"), 1);
    assert.equal(bodies(code, "Run"), 1);
    assert.match(code, /struct ItemsWrap<K, R/);
});

test("an arrow without a parameter in it has one body with its function", () => {
    const code = run(`// A function with a parameter that contains an arrow without one.
function ordered(count: uint32, before: (left: uint32, right: uint32) => boolean): uint32 { let best: uint32 = 0; for (let i: uint32 = 1; i < count; i += 1) { if (before(i, best)) { best = i; } } return best; }
function least<T>(rows: T[], keys: uint32[], scale: uint32): uint32 { const at = ordered(rows.len(), (left, right) => keys[left] * scale < keys[right] * scale); const twice = (x: uint32): uint32 => x * 2; return twice(at) + rows.len(); }
class Box<T> { kept: T; names: string[]; constructor(kept: owned<T>, names: owned<string[]>) { this.kept = move(kept); this.names = move(names); } long(): uint32 { const names: borrow<string[]> = this.names; return ordered(names.len(), (left, right) => names[left] === "b" && names[right] !== "b"); } }
export function main(): void {
    if (least<string>(["a", "b", "c"], [5, 3, 4], 2) !== 5 || least<uint32>([7, 8], [1, 0], 3) !== 4) { throw new Error("least"); }
    const a = new Box<uint32>(1, ["c", "b"]); const b = new Box<string>("x", ["b", "a"]);
    if (a.long() !== 1 || b.long() !== 0) { throw new Error("box"); }
}
`);
    assert.equal(bodies(code, "Least"), 1);
    assert.equal(bodies(code, "Ordered"), 1);
});

test("the elements of a list that can be absent have the type of its slot", () => {
    const code =
        run(`// The elements of a list that can be absent and of a list that an application gives to a parameter.
class Box<T> { items: origins<T[] | null, items>; constructor(items: owned<T[] | null>) { this.items = move(items); } }
function count<T>(box: Box<T>, rows: T[] | null, each: (x: T) => uint32): uint32 {
    let n: uint32 = 0;
    const kept: borrow<T[] | null> = box.items;
    if (kept !== null) { for (const x of kept) { n += each(x); } for (let i: uint32 = 0; i < kept.len(); i += 1) { n += each(kept[i]); } }
    if (rows !== null) { for (const x of rows) { n += each(x); } for (let i: uint32 = 0; i < rows.len(); i += 1) { n += each(rows[i]); } }
    return n;
}
class Keep<K> { rows: (K | null)[]; constructor() { this.rows = []; } put(this: mut<Keep<K>>, x: owned<K | null>): void { this.rows.push(move(x)); } some(): uint32 { let n: uint32 = 0; for (const r of this.rows) { if (r !== null) { n += 1; } } return n; } }

export function main(): void {
    const a = new Box<uint32>([1, 2]); const b = new Box<string>(["x", "yy"]);
    const r: uint32[] = [5]; const s: string[] = ["q"];
    if (count<uint32>(a, r, (x: uint32): uint32 => x) !== 16) { throw new Error("numbers"); }
    if (count<string>(b, s, (x: string): uint32 => x === "x" ? 1 : 10) !== 42) { throw new Error("texts"); }
    if (count<string>(new Box<string>(null), null, (x: string): uint32 => 1) !== 0) { throw new Error("absent"); }
    let k = new Keep<string>(); k.put("a"); k.put(null); let m = new Keep<uint32>(); m.put(3); m.put(null); m.put(0);
    if (k.some() !== 1 || m.some() !== 2) { throw new Error("keep"); }
}
`);
    assert.match(code, /struct Box</);
});

test("lists of values that can be absent are read, filled and taken apart", () => {
    const code =
        run(`// A key that changes inside, lists of optional values read in every way, and a field of type V | null behind a bound.
import { Cell } from "common:cell";
interface Rule<K, V> { take(key: K, value: V): uint32; }
class Counter { hits: Cell<uint32>; constructor() { this.hits = new Cell<uint32>(0); } }
class Plain { n: uint32; constructor(n: uint32) { this.n = n; } }
class A implements Rule<Counter, uint32> { constructor() {} take(key: Counter, value: uint32): uint32 { key.hits.set(key.hits.get() + value); return key.hits.get(); } }
class B implements Rule<Plain, uint32> { constructor() {} take(key: Plain, value: uint32): uint32 { return key.n + value; } }
function twice<K, R extends Rule<K, uint32>>(rule: R, key: K): uint32 { return rule.take(key, 1) + rule.take(key, 2); }
function count<T>(rows: (T | null)[]): uint32 { let n: uint32 = 0; for (const row of rows) { if (row !== null) { n += 1; } } return n; }
function text(rows: (string | null)[]): string { let all = ""; for (const row of rows) { all += row ?? "-"; } return all; }
function numbers(rows: (int32 | null)[]): int32 { let all: int32 = 0; for (const row of rows) { all += row ?? 100; } return all; }
export function main(): void {
    const key = new Counter();
    if (twice<Counter, A>(new A(), key) !== 4 || key.hits.get() !== 3) { throw new Error("cell"); }
    if (twice<Plain, B>(new B(), new Plain(5)) !== 13) { throw new Error("plain"); }
    let words: (string | null)[] = ["a", null];
    words.push("c");
    if (text(words) !== "a-c" || count<string>(words) !== 2) { throw new Error("words"); }
    const fixed: (int32 | null)[] = [null, 1];
    if (numbers(fixed) !== 101 || count<int32>(fixed) !== 1) { throw new Error("numbers"); }
    const [first, second] = fixed;
    if (first !== null || (second ?? 0) !== 1) { throw new Error("parts"); }
    if (words[1] !== null || (words[0] ?? "") !== "a" || (words[2] ?? "") !== "c") { throw new Error("last"); }
}
`);
    assert.match(code, /Maybe</);
});

test("a value made for a call goes to a parameter that another application changes inside", () => {
    const code = run(`import { Cell } from "common:cell";
class Counter { hits: Cell<uint32>; constructor() { this.hits = new Cell<uint32>(0); } }
class Plain { n: uint32; constructor(n: uint32) { this.n = n; } }
function first<K>(key: K, n: uint32): uint32 { return n; }
function two<K>(key: K, n: uint32): uint32 { return first<K>(key, n) + first<K>(key, 1); }
export function main(): void {
    const key = new Counter();
    if (two<Counter>(key, 1) !== 2 || two<Counter>(new Counter(), 1) !== 2 || two<Plain>(new Plain(3), 2) !== 3) { throw new Error("t"); }
}
`);
    assert.notEqual(code, "");
});
