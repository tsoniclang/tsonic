class C { n: int32; constructor(n: int32) { this.n = n; } }
type A = { a: int32, v: C }; type B = { v: C, z: string };
export function run(x: mut<A | B>): int32 { if (is<A>(x)) { let p: mut<C> = x.v; const n = common(x); p.n = 2; return n; } return 0; }
function common(x: A | B): int32 { return x.v.n; }