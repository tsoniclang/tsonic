class P { n: int32; constructor(n: int32) { this.n = n; } }
class F { p: P; constructor(n: int32) { this.p = new P(n); } }
function see(n: int32): int32 { return n; }
function change(n: mut<int32>): void { n = 3; }
function eat(p: mut<P>): int32 { return 1; }
export function f(): int32 { let r = new P(3); let p: mut<P> = r; p.n += eat(r); return r.n; }