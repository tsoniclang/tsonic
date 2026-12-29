function f<N extends comptime<uint32>>(x: int32): int32 { const b: uint32 = N; return x << b; }
export function run(): int32 { return f<40>(1); }