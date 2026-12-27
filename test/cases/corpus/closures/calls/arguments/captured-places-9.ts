class P { n: int32; m: int32; constructor(n: int32, m: int32) { this.n = n; this.m = m; } }
class Box { p: P; constructor(p: owned<P>) { this.p = move(p); } sum(this: mut<Box>, a: int32): int32 { let k = (x: int32): void => { this.p.n += x; }; k(a); k(a); return this.p.n; } }
export function f(a: int32): int32 { let b = new Box(new P(1, 2)); return b.sum(a) * 10 + b.p.n; }