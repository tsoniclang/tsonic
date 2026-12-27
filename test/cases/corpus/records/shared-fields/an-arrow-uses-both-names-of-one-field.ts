type A = { v: int32, a: int32 }; type B = { v: int32, b: string };
function g(x: mut<A | B>): int32 { let f = (): int32 => { let sum = x.v; if (is<A>(x)) { x.v = 6; } return sum * 10 + x.v; }; return f(); }
export function run(): int32 { let x: A | B = { v: 1, a: 5 }; return g(x); }