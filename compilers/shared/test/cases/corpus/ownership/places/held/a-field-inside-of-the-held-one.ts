class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = 0; } }
class S { p: P; constructor(n: int32) { this.p = new P(n); } }
function next(n: mut<int32>): int32 { n += 1; return n; }
export function run(): int32 { let s = new S(1); let m: mut<int32> = s.p.m; s.p.n = next(m) + next(m); return s.p.n * 10 + s.p.m; }