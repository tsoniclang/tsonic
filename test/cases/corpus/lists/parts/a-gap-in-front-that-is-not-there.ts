function second<N extends comptime<uint32>>(xs: int32[N]): int32 { const [, a] = xs; return a; }
export function run(): int32 { const xs: int32[0] = []; return second<0>(xs); }