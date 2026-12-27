function f<N extends comptime<int32>>(xs: int32[4], c: boolean): int32 { let b: int32 = N; if (c) b = 1; return xs[uint32(b)]; }
export function run(): int32 { return f<9>([5, 6, 7, 8], true); }