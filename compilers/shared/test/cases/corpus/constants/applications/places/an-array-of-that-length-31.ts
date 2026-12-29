function size(): uint32 { return 31; }
const k: uint32 = size();
function f<N extends comptime<uint32>>(x: int32[N]): int32 { return x[k]; }
export function run(): int32 { return f<32>(new int32[32]()); }