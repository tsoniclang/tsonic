class C { n: int32; constructor(n: int32) { this.n = n; } }
type A = { a: int32, v: C }; type B = { b: string, v: C };
export function run(x: mut<A | B>): int32 { const p: borrow<C> = x.v; if (is<A>(x)) { x.v.n = 0; } return p.n; }