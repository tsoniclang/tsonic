type A = { v: int32 | null, a: int32 }; type B = { v: int32 | null, b: string };
function f(x: A | B): int32 { if (is<A>(x)) { if (x.v === null) return 1; } else if (x.v === null) return 2; return x.v; }
export function run(): int32 { return f({ v: null, a: 1 }) * 100 + f({ v: null, b: "" }) * 10 + f({ v: 3, b: "" }); }