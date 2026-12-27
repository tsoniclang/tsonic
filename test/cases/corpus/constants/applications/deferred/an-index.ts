function f<N extends comptime<uint32>>(x: int32[4]): int32 { return x[comptime(N)]; }
export const j = f<4>([1, 2, 3, 4]);