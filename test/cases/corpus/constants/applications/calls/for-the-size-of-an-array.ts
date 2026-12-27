function o<N extends comptime<uint32>>(x: int32): int32 { return x << comptime(N); }
function t<N extends comptime<uint32>>(b: boolean): uint32 { return b ? 3 : (o<N>(1) > 0 ? 1 : 2); }
export function run(): int32 { const m: uint32 = comptime(t<33>(true)); const xs: int32[m] = [1, 2, 3]; return xs[0]; }