function f<N extends comptime<uint32>>(xs: int32[4]): int32 { const b: uint32 = N; return xs[b * 4]; }
export function run(): int32 { return f<7>([5, 6, 7, 8]); }