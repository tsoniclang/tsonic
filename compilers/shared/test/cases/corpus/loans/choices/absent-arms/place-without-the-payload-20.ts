class A { n: int32; constructor(n: int32) { this.n = n; } }
class V { v: borrow<A>; constructor(v: A) { this.v = v; } }
export function f(flag: boolean, input: mut<A | null>, k: A): int32 { let g = new V(k); for (let i: int32 = 0; i < 3; i += 1) { if (input === null) g = new V((flag ? input : k) ?? k); input = new A(i); } return g.v.n; }