class P { n: int32; m: int32; constructor(n: int32, m: int32) { this.n = n; this.m = m; } }
class Q { p: P; constructor(p: owned<P>) { this.p = move(p); } }
export function f(a: int32): int32 { let q = new Q(new P(a, 1)); let k = (): int32 => { q.p.m += a; return q.p.n; }; k(); k(); return k() * 100 + q.p.m; }