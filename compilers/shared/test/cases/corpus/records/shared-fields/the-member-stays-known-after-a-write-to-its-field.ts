type A = { v: int32 | null, a: int32 }; type B = { v: int32 | null, b: string };
function f(x: mut<A | B>): int32 { if (is<A>(x)) { x.v = null; x.v = 4; return x.a * 10 + x.v; } return 0; }
export function run(): int32 { let x: A | B = { v: 1, a: 5 }; return f(x); }