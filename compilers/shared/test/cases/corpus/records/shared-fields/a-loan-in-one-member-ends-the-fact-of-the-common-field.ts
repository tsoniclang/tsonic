type A = { v: int32 | null, a: int32 }; type B = { v: int32 | null, b: string };
function wipe(y: mut<int32 | null>): void { y = null; }
export function run(x: mut<A | B>): int32 { if (x.v === null) return 0; if (is<A>(x)) { wipe(x.v); } return x.v; }