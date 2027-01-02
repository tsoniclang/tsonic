import assert from "node:assert/strict";
import test from "node:test";
import { run } from "../../support/generated-program.mjs";

test("all applications of a generic union have the same numbers for their alternatives", () => {
    const code = run(`class One<T> { value: T; constructor(value: owned<T>) { this.value = move(value); } }
class Two<T> { value: T; n: uint32; constructor(value: owned<T>, n: uint32) { this.value = move(value); this.n = n; } }
type Kind<T> = One<T> | Two<T>;
class Row<T> { kind: Kind<T>; constructor(kind: owned<Kind<T>>) { this.kind = move(kind); } }
function two<T>(row: Row<T>): uint32 { const kind: borrow<Kind<T>> = row.kind; return is<Two<T>>(kind) ? kind.n : 1; }
export function main(): void {
    const a = new Row<string>(new Two<string>("x", 4)); const b = new Row<uint32>(new One<uint32>(3)); const c = new Row<uint32>(new Two<uint32>(3, 5));
    if (two<string>(a) !== 4 || two<uint32>(b) !== 1 || two<uint32>(c) !== 5) { throw new Error("two"); }
}
`);
    assert.equal(code.match(/struct Kind</g).length, 1);
});

test("a loan goes to a union that has one alternative more, or two of one class", () => {
    const code =
        run(`// The alternatives of generic unions: a parameter itself, a list of it, two applications of one class, and lent widening.
class One<T> { value: T; constructor(value: owned<T>) { this.value = move(value); } }
class Bad { code: uint32; constructor(code: uint32) { this.code = code; } }
class Worse { constructor() {} }
type Opt<T> = T | Bad;
type Many<T> = T[] | Bad;
type Pair<A, B> = One<A> | One<B> | Bad;
type Small<T> = One<T> | Bad;
type Large<T> = One<T> | Bad | Worse;
function opt<T>(x: Opt<T>): uint32 { return is<Bad>(x) ? x.code : 0; }
function many<T>(x: Many<T>): uint32 { return is<Bad>(x) ? x.code : x.len(); }
function large<T>(x: Large<T>): uint32 { if (is<Worse>(x)) { return 100; } return is<Bad>(x) ? x.code : 50; }
function widen<T>(x: Small<T>): uint32 { return large<T>(x); }
function both(x: One<int32> | One<string> | Bad): uint32 { if (is<One<int32>>(x)) { return 1; } return is<One<string>>(x) ? 2 : x.code; }
function lend(x: One<int32> | Bad): uint32 { return both(x); }
function lendText(x: One<string> | Bad): uint32 { return both(x); }
function narrow(x: One<int32> | One<string> | Bad): uint32 { if (is<One<int32>>(x)) { return 9; } return lendText(x); }
function only(x: One<int32> | One<string> | Bad): uint32 { if (is<One<string>>(x)) { return lendText(x) + 10; } return 0; }
function pair<A, B>(x: Pair<A, B>): uint32 { return is<Bad>(x) ? x.code : 3; }
class Box<T> { kind: Small<T>; constructor(kind: owned<Small<T>>) { this.kind = move(kind); } take(this: mut<Box<T>>, next: owned<Small<T>>): void { this.kind = move(next); } seen(): uint32 { return large<T>(this.kind); } }
export function main(): void {
    const n: Opt<int32> = 5; const s: Opt<string> = new Bad(4);
    if (opt<int32>(n) !== 0 || opt<string>(s) !== 4 || opt<string>("x") !== 0) { throw new Error("opt"); }
    const a: Many<int32> = [1, 2]; const b: Many<string> = new Bad(8);
    if (many<int32>(a) !== 2 || many<string>(b) !== 8) { throw new Error("many"); }
    if (widen<int32>(new One<int32>(1)) !== 50 || widen<string>(new Bad(6)) !== 6 || large<string>(new Worse()) !== 100) { throw new Error("widen"); }
    const one = new One<int32>(1); const text = new One<string>("t");
    if (lend(one) !== 1 || lendText(text) !== 2 || lend(new Bad(7)) !== 7 || narrow(text) !== 2 || narrow(one) !== 9 || only(text) !== 12 || only(one) !== 0) { throw new Error("both"); }
    if (pair<int32, string>(one) !== 3 || pair<string, int32>(text) !== 3 || pair<boolean, string>(new Bad(1)) !== 1) { throw new Error("pair"); }
    let box = new Box<string>(new Bad(3)); let other = new Box<int32>(new One<int32>(3));
    if (box.seen() !== 3 || other.seen() !== 50) { throw new Error("box"); }
    box.take(new One<string>("y")); other.take(new Bad(2));
    if (box.seen() !== 50 || other.seen() !== 2) { throw new Error("take"); }
}
`);
    assert.match(code, /\.Renumber\(/);
});
