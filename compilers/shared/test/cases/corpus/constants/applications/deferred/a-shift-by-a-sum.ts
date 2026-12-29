function size(): uint32 { return 1; }
const k: uint32 = size();
function f<N extends comptime<uint32>>(x: int32): int32 { return x << (comptime(N) + k); }
export const j = f<31>(1);