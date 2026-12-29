class P { n: int32; m: int32; constructor(n: int32, m: int32) { this.n = n; this.m = m; } }
function change(p: mut<P>): int32 { let k = (x: int32): void => { p.n = p.n * 10 + x; }; k(1); k(2); return p.n; }
export function f(a: int32): int32 { let p = new P(a, 0); return change(p) + p.n; }