class P { n: int32; constructor(n: int32) { this.n = n; } }
class F { parsed: P; constructor(n: int32) { this.parsed = new P(n); } at(): borrow<F, this> { return this; } edit(this: mut<F>): mut<F, this> { return this; } }
class V { readonly p: borrow<P, p>; constructor(p: P) { this.p = p; } }
function id(v: F): borrow<F, v> { return v; }
export function f(): int32 { const r = new F(3); let s: int32 = 0; for (let i: int32 = 0; i < 3; i += 1) { const p: borrow<P> = r.at().parsed; s += p.n; } return s; }