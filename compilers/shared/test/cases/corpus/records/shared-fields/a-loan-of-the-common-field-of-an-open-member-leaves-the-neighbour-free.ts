class C { n: int32; constructor(n: int32) { this.n = n; } }
type A = { a: int32, v: C };
function f<T extends { v: C }>(x: mut<T | A>): int32 { const p: borrow<C> = x.v; if (is<A>(x)) { x.a = 0; } return p.n; }
export function run(): int32 { let x: { v: C, z: string } | A = { a: 1, v: new C(3) }; return f<{ v: C, z: string }>(x); }