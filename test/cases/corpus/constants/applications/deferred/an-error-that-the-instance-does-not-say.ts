function f<N extends comptime<uint32>>(x: int32[], i: uint32): int32 { return x[i] + int32(comptime(N)); }
export const j = f<4>([1, 2], 9);