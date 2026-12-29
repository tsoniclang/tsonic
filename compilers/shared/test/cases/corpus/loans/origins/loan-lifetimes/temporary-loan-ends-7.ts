class A { n: int32; constructor(n: int32) { this.n = n; } }
class V { v: borrow<A>; constructor(v: A) { this.v = v; } }
export function f(k: mut<A | null>, other: A): int32 { let g = new V(other); if (other.n === 1) { g = new V(k ?? other); } k = null; return g.v.n; }