type A = { a: int32, v: int32 | null }; type B = { v: int32 | null, z: string };
function f(x: mut<A | B>): int32 { if (x.v === null) return 0; if (is<A>(x)) { x.a = 1; } return x.v; }
export function run(): int32 { let x: A | B = { a: 0, v: 7 }; let y: A | B = { v: 8, z: "" }; return f(x) * 10 + f(y); }