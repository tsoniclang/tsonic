class A { n: int32; constructor(n: int32) { this.n = n; } }
class V { v: borrow<A>; constructor(v: A) { this.v = v; } }
export function f(k: A | null, other: A): int32 { let g = new V(other); if (other.n === 1) { const inner = new A(1); const v: borrow<A> = inner; g = new V(v); } return g.v.n; }