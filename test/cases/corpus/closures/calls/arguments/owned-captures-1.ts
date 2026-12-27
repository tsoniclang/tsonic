class P { n: int32; m: int32; constructor(n: int32, m: int32) { this.n = n; this.m = m; } }
function line(p: P, x: int32): int32 { return p.n * x + p.m; }
function make(p: owned<P>): (x: int32) => int32 { return move((x) => line(p, x)); }
export function f(a: int32): int32 { const k = make(new P(a, 1)); const j = make(new P(2, 5)); return k(10) * 100 + j(3); }