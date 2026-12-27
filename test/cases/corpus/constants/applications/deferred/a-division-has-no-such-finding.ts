function f<N extends comptime<int32>>(x: int32): int32 { return x / (comptime(N) - 1); }
export const j = f<1>(1);