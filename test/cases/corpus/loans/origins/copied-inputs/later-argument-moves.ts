class P implements ImplicitlyCopyable { x: int32; constructor(x: int32) { this.x = x; } }
function two(a: P, b: owned<P>): int32 { return a.x * 10 + b.x; }
export function run(): int32 { let p = new P(3); return two(p, move(p)); }