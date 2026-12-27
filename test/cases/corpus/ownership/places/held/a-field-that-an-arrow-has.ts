class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = 0; } }
class S { p: P; constructor(n: int32) { this.p = new P(n); } }
export function run(): int32 { let s = new S(1); let m: mut<int32> = s.p.m; let more = (): int32 => { m += 4; return m; }; s.p.n = more(); return s.p.n * 10 + s.p.m; }