function f<N extends comptime<uint32>>(x: int32[4]): uint32 { return x.slice(comptime(N)).count; }
export const j = f<5>([1, 2, 3, 4]);