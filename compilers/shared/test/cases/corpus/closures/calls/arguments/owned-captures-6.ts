class P { n: int32; m: int32; constructor(n: int32, m: int32) { this.n = n; this.m = m; } }
function sum(p: P): int32 { return p.n + p.m; }
export function f(a: int32): int32 { const p = new P(a, 1); const outer = move((): int32 => { const inner = (): int32 => sum(p); return inner() * 2; }); return outer() + outer(); }