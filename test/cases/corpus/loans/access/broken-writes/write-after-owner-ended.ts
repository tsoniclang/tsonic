class P { n: int32; constructor(n: int32) { this.n = n; } }
class F { p: P; constructor(n: int32) { this.p = new P(n); } }
function see(n: int32): int32 { return n; }
function change(n: mut<int32>): void { n = 3; }
export function f(): int32 { let o = new P(1); let k: int32 = 0; { let m = new M(o); { let q = new P(2); m = new M(q); } m.p.n = 4; } return o.n; }
class M { p: mut<P, p>; constructor(p: mut<P>) { this.p = p; } }