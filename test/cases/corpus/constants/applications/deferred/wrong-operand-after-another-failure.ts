function f<N extends comptime<uint32>>(x: int32): int32 { return (x << comptime(N)) + (1 / x); }
export const b = f<1>(0);
export const a = f<32>(1);