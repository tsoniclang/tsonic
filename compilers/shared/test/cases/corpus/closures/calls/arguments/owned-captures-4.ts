class P { n: int32; m: int32; constructor(n: int32, m: int32) { this.n = n; this.m = m; } }
function first(p: P): int32 { return p.n; }
export function f(a: int32): int32 { const p = new P(a, 1); const k = move((): (() => int32) => { const q = first(p); return move(() => q + 1); }); return k()() * 10 + k()(); }