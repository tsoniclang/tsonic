class A { n: int32; constructor(n: int32) { this.n = n; } }
class V { v: borrow<A>; constructor(v: A) { this.v = v; } }
export function f(k: A | null, other: A): int32 { let g = new V(other); for (let i: int32 = 0; i < 3; i += 1) { g = new V(k ?? other); } return g.v.n; }