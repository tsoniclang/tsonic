type A = { a: int32 }; type B = { b: int32 }; type C = { c: int32 }; type D = { a: int32, c: int32 };
type E = { a: int32, b: int32 };
function f<T, N extends comptime<uint32>>(x: T): int32 { if (has<A>(x) && has<B>(x)) { return 1 << N; } return 5; }
export function run(): int32 { return f<A | B | E, 32>({ a: 1 }); }