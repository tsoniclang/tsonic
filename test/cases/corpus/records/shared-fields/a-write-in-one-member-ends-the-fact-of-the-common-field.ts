type A = { v: int32 | null, a: int32 }; type B = { v: int32 | null, b: string };
export function run(x: mut<A | B>): int32 { if (x.v === null) return 0; if (is<A>(x)) { x.v = null; } return x.v; }