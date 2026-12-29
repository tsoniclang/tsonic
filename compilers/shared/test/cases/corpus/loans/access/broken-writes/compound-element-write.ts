class P { n: int32; constructor(n: int32) { this.n = n; } }
class F { p: P; constructor(n: int32) { this.p = new P(n); } }
function see(n: int32): int32 { return n; }
function change(n: mut<int32>): void { n = 3; }
export function f(): int32 { let xs: int32[2] = [1, 2]; let p: mut<int32[2]> = xs; xs[0] = 4; p[1] += 8; return xs[0]; }