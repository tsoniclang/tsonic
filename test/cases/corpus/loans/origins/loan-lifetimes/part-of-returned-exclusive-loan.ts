class P { n: int32; constructor(n: int32) { this.n = n; } }
class F { parsed: P; constructor(n: int32) { this.parsed = new P(n); } at(): borrow<F, this> { return this; } edit(this: mut<F>): mut<F, this> { return this; } }
class V { readonly p: borrow<P, p>; constructor(p: P) { this.p = p; } }
function id(v: F): borrow<F, v> { return v; }
export function f(): int32 { let r = new F(3); { let p: mut<P> = r.edit().parsed; p.n = 8; } return r.parsed.n; }