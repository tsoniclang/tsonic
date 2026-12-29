class P { n: int32; constructor(n: int32) { this.n = n; } }
class F { parsed: P; constructor(n: int32) { this.parsed = new P(n); } }
class V { p: borrow<P, p>; constructor(p: P) { this.p = p; } }
class M { p: mut<P, p>; constructor(p: mut<P>) { this.p = p; } }
export function f(): int32 { let r = new F(3); const o = new P(1); let s = new V(o); { const q: borrow<F> = r; s = new V(q.parsed); } r.parsed.n = 5; return s.p.n; }