type A = { v: int32 | null, a: int32 };
export function run<T extends { v: int32 | null }>(x: mut<T | A>): int32 { if (x.v === null) return 0; if (is<A>(x)) { x.v = null; } return x.v; }