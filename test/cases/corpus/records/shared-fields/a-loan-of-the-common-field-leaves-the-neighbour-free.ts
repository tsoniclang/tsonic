class C { n: int32; constructor(n: int32) { this.n = n; } }
type A = { a: int32, v: C }; type B = { v: C, z: string };
function f(x: mut<A | B>): int32 { const p: borrow<C> = x.v; if (is<A>(x)) { x.a = 0; } return p.n; }
export function run(): int32 { let x: A | B = { a: 1, v: new C(3) }; let y: A | B = { v: new C(4), z: "" }; return f(x) * 10 + f(y); }