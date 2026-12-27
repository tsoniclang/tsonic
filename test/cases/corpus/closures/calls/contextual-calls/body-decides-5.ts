class P { n: int32; constructor(n: int32) { this.n = n; } }
function g(step: (p: P) => P): int32 { return step(new P(2)).n; }
function g(step: (p: int32) => int32): int32 { return 0; }
export function f(): int32 { return g(p => new P(p.n + 3)); }