type A = { v: int32 | null }; type B = { v: string | null };
function f(x: A | B): int32 { if (is<A>(x)) { if (x.v === null) return 1; } else if (x.v === null) return 2; if (is<A>(x)) return x.v; return x.v === "b" ? 4 : 5; }
export function run(): int32 { return f({ v: 3 }) * 10 + f({ v: "b" }); }