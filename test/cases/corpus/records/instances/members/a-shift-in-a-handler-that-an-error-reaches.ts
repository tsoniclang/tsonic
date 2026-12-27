type A = { a: int32 }; type B = { b: int32 }; type C = { c: int32 }; type D = { a: int32, c: int32 };
function risk(n: int32): int32 { if (n > 5) throw new Error("n"); return n; }
function f<T, N extends comptime<uint32>>(x: T, n: int32): int32 { let r: int32 = 0; try { r = risk(n); } catch (e) { if (has<A>(x)) r = 1 << N; } return r; }
export function run(): int32 { return f<A | B, 32>({ a: 1 }, 1); }