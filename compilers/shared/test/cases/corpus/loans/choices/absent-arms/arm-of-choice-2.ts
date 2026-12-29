class A { n: int32; constructor() { this.n = 0; } } class B { n: int32; constructor() { this.n = 0; } } class D { n: int32; constructor() { this.n = 0; } } class Box { u: A | B | D; constructor() { this.u = new A(); } }
function see(n: A): void { }
export function f(b: mut<Box>): void {
  const v: borrow<A | B | D> = b.u; if (is<D>(v)) return;
  const w: borrow<A | B> = v; if (is<A>(w)) { const x: borrow<A> = w; b.u = new D(); see(x); }
}