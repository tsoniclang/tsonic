import assert from "node:assert/strict";
import test from "node:test";
import { run } from "../../support/generated-program.mjs";

const count = (code, pattern) => [...code.matchAll(pattern)].length;

test("functions that differ only in a number have one body, also through a caller", () => {
    const code = run(`import { type comptime } from "lang:comptime";
function half<N extends comptime<uint32>>(): uint32 { return N / 2; }
function side<N extends comptime<uint32>>(): uint32 { if (N > 4) { return 1; } return 2; }
function at<N extends comptime<uint32>>(rows: int32[N], i: uint32): int32 { return i < N ? rows[i] : 0; }
function outer<N extends comptime<uint32>>(): uint32 { return half<N>() + side<N>(); }
export function main(): void {
    if (half<4>() + half<8>() !== 6) throw new Error("half");
    if (side<4>() !== 2 || side<8>() !== 1) throw new Error("side");
    if (outer<4>() !== 4 || outer<8>() !== 5) throw new Error("outer");
    const four: int32[4] = [1, 2, 3, 4];
    const eight: int32[8] = [1, 2, 3, 4, 5, 6, 7, 8];
    if (at<4>(four, 2) + at<8>(eight, 7) + at<4>(four, 7) !== 11) throw new Error("at");
}`);
    for (const name of ["Half", "Side", "Outer", "At"]) {
        assert.equal(count(code, new RegExp(`internal static u?int ${name}\\w*[<(]`, "g")), 1, name);
    }
});

test("a type number reaches one body through a caller", () => {
    const code = run(`import { typeid } from "lang:ast";
function id<T>(): uint32 { return typeid<T>(); }
function outer<T>(): uint32 { return id<T>(); }
export function main(): void {
    if (outer<int32>() === outer<string>() || outer<int32>() !== typeid<int32>()) throw new Error("identity");
}`);
    assert.equal(count(code, /internal static uint (?:Id|Outer)\w*[<(]/g), 2);
});

test("own classes answer a bound themselves, for one class as for two, and pass it on", () => {
    for (const more of ["", 'if (again(new Second(2), 1)) throw new Error("second");']) {
        const code = run(`interface Rule<T> { keeps(n: T): boolean; raise(this: mut<this>): void; }
class First implements Rule<int32> {
    limit: int32; constructor(limit: int32) { this.limit = limit; }
    keeps(n: int32): boolean { return n > this.limit; } raise(this: mut<this>): void { this.limit += 1; }
}
class Second implements Rule<int32> {
    limit: int32; constructor(limit: int32) { this.limit = limit; }
    keeps(n: int32): boolean { return n === this.limit; } raise(this: mut<this>): void { this.limit += 2; }
}
function ask<R extends Rule<int32>>(rule: R, n: int32): boolean { return rule.keeps(n); }
function again<R extends Rule<int32>>(rule: R, n: int32): boolean { return ask<R>(rule, n); }
function lift<R extends Rule<int32>>(rule: mut<R>): void { rule.raise(); }
export function main(): void {
    let first = new First(1);
    lift(first);
    if (again(first, 2) || !again(first, 3)) throw new Error("first");
    ${more}
}`);
        assert.match(code, /default\(R\)\.Keeps\((?:in )?rule, n\)/);
        assert.match(code, /default\(R\)\.Raise\(ref rule\)/);
        assert.match(code, /Ask<R>\(/);
        assert.equal(count(code, /internal static bool (?:Ask|Again)\w*[<(]/g), 2);
    }
});

test("numbers compare through their own operator and NaN equals nothing", () => {
    const code = run(`function same<K extends int32 | float64>(a: K, b: K): boolean { return a === b; }
function outer<K extends int32 | float64>(a: K, b: K): boolean { return same<K>(a, b); }
export function main(): void {
    const none = 0.0 / 0.0;
    if (!outer<int32>(3, 3) || outer<int32>(3, 4) || outer<float64>(none, none) || !outer<float64>(0.5, 0.5)) {
        throw new Error("numbers");
    }
}`);
    assert.match(code, /IEqualityOperators<K, K, bool>/);
    assert.equal(count(code, /internal static bool (?:Same|Outer)\w*[<(]/g), 2);
});

test("ends of two parameters stay with their own values when a call between them fails", () => {
    run(`import { Rc } from "common:rc";
import { Cell } from "common:cell";
import { drop } from "lang:classes";
class Hooked {
    ends: Rc<Cell<int32>>;
    constructor(ends: owned<Rc<Cell<int32>>>) { this.ends = move(ends); }
    @drop end(this: mut<Hooked>): void { this.ends.value.set(this.ends.value.get() + 1); }
}
class Plain { items: int32[]; constructor(n: int32) { this.items = [n]; } }
class Box<T> { item: T; constructor(item: owned<T>) { this.item = move(item); } }
function check(stop: boolean): void { if (stop) throw new Error("stop"); }
function two<A, B>(a: owned<A>, b: owned<B>, stop: boolean): int32 {
    const left = new Box<A>(move(a));
    check(stop);
    const right = new Box<B>(move(b));
    check(false);
    return 2;
}
export function main(): void {
    const ends = new Rc<Cell<int32>>(new Cell<int32>(0));
    try { two<Hooked, Plain>(new Hooked(ends.clone()), new Plain(1), true); } catch (error) { }
    if (ends.value.get() !== 1) throw new Error("first stopped");
    two<Hooked, Plain>(new Hooked(ends.clone()), new Plain(1), false);
    if (ends.value.get() !== 2) throw new Error("first");
    try { two<Plain, Hooked>(new Plain(1), new Hooked(ends.clone()), true); } catch (error) { }
    if (ends.value.get() !== 3) throw new Error("second stopped");
    two<Plain, Hooked>(new Plain(1), new Hooked(ends.clone()), false);
    if (ends.value.get() !== 4) throw new Error("second");
}`);
});

test("an arrow of one function ends its values when a different call fails in each application", () => {
    run(`import { Rc } from "common:rc";
import { Cell } from "common:cell";
import { drop } from "lang:classes";
interface Work { one(): int32; two(): int32; }
class Early implements Work { one(): int32 { throw new Error("one"); } two(): int32 { return 2; } }
class Late implements Work { one(): int32 { return 1; } two(): int32 { throw new Error("two"); } }
class Hooked {
    ends: Rc<Cell<int32>>;
    constructor(ends: owned<Rc<Cell<int32>>>) { this.ends = move(ends); }
    @drop end(this: mut<Hooked>): void { this.ends.value.set(this.ends.value.get() + 1); }
}
function call(step: () => int32): int32 { return step(); }
function use<W extends Work>(work: W, ends: Rc<Cell<int32>>): int32 {
    return call(() => {
        const first = new Hooked(ends.clone());
        const a = work.one();
        const second = new Hooked(ends.clone());
        return a + work.two();
    });
}
export function main(): void {
    const ends = new Rc<Cell<int32>>(new Cell<int32>(0));
    let caught: int32 = 0;
    try { use(new Early(), ends); } catch (error) { caught += 1; }
    if (caught !== 1 || ends.value.get() !== 1) throw new Error("early");
    try { use(new Late(), ends); } catch (error) { caught += 1; }
    if (caught !== 2 || ends.value.get() !== 3) throw new Error("late");
}`);
});
