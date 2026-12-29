class P { n: int32; constructor(n: int32) { this.n = n; } }
class F { p: P; constructor(n: int32) { this.p = new P(n); } }
function see(n: int32): int32 { return n; }
function change(n: mut<int32>): void { n = 3; }
export function f(): int32 { let r = new F(3); let p: mut<P> = r.p; r.p.n = 4; p.n -= see(2); return r.p.n; }