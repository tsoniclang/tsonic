function size(): uint32 { return 30; }
const k: uint32 = size();
function f<N extends comptime<uint32>>(x: int32): int32 { return x << (N + k); }
export function run(): int32 { return f<1>(1); }