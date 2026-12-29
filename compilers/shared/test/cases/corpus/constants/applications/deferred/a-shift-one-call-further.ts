function f<N extends comptime<uint32>>(x: int32): int32 { return x << comptime(N); }
function g<N extends comptime<uint32>>(x: int32): int32 { return f<N>(x); }
export const j = g<32>(1);