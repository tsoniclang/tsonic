function f<N extends comptime<uint32>>(x: int32): int32 { return x << comptime(N); }
export function g(): int32 { return comptime(f<32>(1)); }