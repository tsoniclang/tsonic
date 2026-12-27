class P implements ImplicitlyCopyable { n: int32; constructor(n: int32) { this.n = n; } }
export function f(): int32 { const p = comptime(new P(3)); return p.n; }