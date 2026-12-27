class P implements ImplicitlyCopyable { x: int32; constructor(x: int32) { this.x = x; } }
function f(a: P, b: mut<P>): int32 { b.x = 50; return a.x; }
export function run(): int32 { let p = new P(3); return f(p, p) * 100 + p.x; }