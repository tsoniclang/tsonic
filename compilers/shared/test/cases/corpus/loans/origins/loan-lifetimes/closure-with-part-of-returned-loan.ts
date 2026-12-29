class P { n: int32; constructor(n: int32) { this.n = n; } }
class F { parsed: P; constructor(n: int32) { this.parsed = new P(n); } at(): borrow<F, this> { return this; } edit(this: mut<F>): mut<F, this> { return this; } }
class V { readonly p: borrow<P, p>; constructor(p: P) { this.p = p; } }
function id(v: F): borrow<F, v> { return v; }
function use(g: () => int32): int32 { return g(); }
export function f(): int32 { const r = new F(3); const p: borrow<P> = r.at().parsed; return use(() => p.n); }