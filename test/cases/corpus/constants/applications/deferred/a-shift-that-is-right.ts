function f<N extends comptime<uint32>>(x: int32): int32 { return x << comptime(N); }
const j = f<31>(1);
export function run(): int32 { return j; }