class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = 0; } }
class S { p: P; constructor(n: int32) { this.p = new P(n); } }
class Two { a: P; b: P; constructor() { this.a = new P(1); this.b = new P(2); } }
export function run(): int32 { let two = new Two(); let b: mut<P> = two.b; let old = (): int32 => { b = new P(5); return 7; }; two.a.n = old(); return two.a.n * 10 + two.b.n; }