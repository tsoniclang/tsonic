function f(a: { x: int32 }, b: mut<{ x: int32 }>): int32 { b = { x: 5 }; return a.x; }
export function run(): int32 { let p = { x: int32(3) }; return f(p, p) * 10 + p.x; }