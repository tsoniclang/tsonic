function f<N extends comptime<uint32>>(x: int32): int32 { return x << comptime(N); }
export const i = f<32>(1);
export const j = f<32>(2);