function take(n: int32, m: int32): void {}
function given(x: never): void { take(1, x); }
function app<T>(f: (v: owned<T>) => T, x: owned<T>): origins<T, x> { return move(x); }
type Item = Task<int32>;
function id(x: owned<Item>) { return move(x); }
function named(x: owned<never>): void { app<Item>(id, x); }
function earlier(x: never): void { take(x, 1); }
function discard(x: never): void { x; }
function test(x: { value: never }): void { if (x.value) {} }
function sum(x: { value: never }): int32 { return 1 + x.value; }
function element(xs: int32[], n: never): int32 { return xs[n]; }
function literal(n: never): void { const xs: int32[] = [1, n, 2]; }
class Box<T> { value: T; constructor(x: owned<T>) { this.value = move(x); } }
function project(x: Box<never>): void { const n = x.value; }
export function read(xs: never[]): int32 { return xs[0]; }