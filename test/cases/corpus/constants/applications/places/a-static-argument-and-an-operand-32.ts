function size(): uint32 { return 31; }
function f<N extends comptime<uint32>>(x: int32): int32 { return x << (N + comptime(size())); }
export function run(): int32 { return f<1>(1); }