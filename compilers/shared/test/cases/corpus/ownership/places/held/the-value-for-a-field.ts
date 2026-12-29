class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = 0; } }
class S { p: P; constructor(n: int32) { this.p = new P(n); } }
export function run(): int32 { let s = new S(1); let old = (): int32 => { s.p = new P(5); return 7; }; s.p.n = old(); return s.p.n; }