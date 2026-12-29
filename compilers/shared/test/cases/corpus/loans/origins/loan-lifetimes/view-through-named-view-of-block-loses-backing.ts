class P { n: int32; constructor(n: int32) { this.n = n; } }
class F { parsed: P; constructor(n: int32) { this.parsed = new P(n); } }
class V { p: borrow<P, p>; constructor(p: P) { this.p = p; } }
class M { p: mut<P, p>; constructor(p: mut<P>) { this.p = p; } }
export function f(): int32 { const o = new P(1); let s = new V(o); { const r = new P(3); const v = new V(r); s = new V(v.p); } return s.p.n; }