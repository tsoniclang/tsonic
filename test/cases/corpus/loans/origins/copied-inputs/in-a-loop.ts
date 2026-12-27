class P implements ImplicitlyCopyable { x: int32; constructor(x: int32) { this.x = x; } }
function see(a: P): int32 { return a.x; }
function f(a: P, b: mut<P>): int32 { b.x += 1; return a.x; }
export function run(): int32 { let p = new P(1); let all: int32 = 0; for (let i: int32 = 0; i < 3; i += 1) { all += see(p); all = all * 10 + f(p, p); } return all; }