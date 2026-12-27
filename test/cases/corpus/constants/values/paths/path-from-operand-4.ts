class P implements ImplicitlyCopyable { n: int32; constructor(n: int32) { this.n = n; } plus(k: int32): int32 { return this.n + k; } }
class Q implements ImplicitlyCopyable { p: P; constructor(p: P) { this.p = p; } }
export function f(): int32 { const q = comptime(new Q(new P(3))).p; return q.n; }