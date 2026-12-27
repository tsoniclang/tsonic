class C { n: int32; constructor() { this.n = 0; } }
class V { c: borrow<C, c>; constructor(c: C) { this.c = c; } }
export function f(a: C, b: mut<C>): int32 {
  let xs: V[2] = [new V(a), new V(a)];
  xs[0] = new V(b); b.n = 1; return xs[1].c.n;
}