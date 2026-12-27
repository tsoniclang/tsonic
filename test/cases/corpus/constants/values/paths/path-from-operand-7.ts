class P implements ImplicitlyCopyable { n: int32; constructor(n: int32) { this.n = n; } plus(k: int32): int32 { return this.n + k; } }
class Q implements ImplicitlyCopyable { p: P; constructor(p: P) { this.p = p; } }
function h(): int32 { return comptime(new Q(new P(3))).p.n + 1; }
export function f(): int32 { return comptime(h()); }