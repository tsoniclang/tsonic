class P implements ImplicitlyCopyable { n: int32; constructor(n: int32) { this.n = n; } }
function g(): P | null { return new P(1); }
export function f(): int32 { const p = comptime(g()); return p === null ? 0 : p.n; }