function see(n: int32): void {}
class A { n: int32; constructor(n: int32) { this.n = n; } }
class E { v: borrow<A>; constructor(v: A) { this.v = v; } @drop end(this: mut<E>): void { see(this.v.n); } }
export function f(k: A | null, other: A): void { const e = new E(k ?? other); }