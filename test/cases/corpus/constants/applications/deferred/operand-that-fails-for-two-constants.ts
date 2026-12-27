function f<N extends comptime<uint32>>(x: int32): int32 { return x << comptime(1 / N); }
export const a = f<0>(1);
export const b = f<0>(2);
export const c = f<1>(2);