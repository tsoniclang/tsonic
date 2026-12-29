function twoi(x: int32): int32 { return x * 2; }
function size<K extends comptime<uint32>>(): uint32 { return K; }
export function run(): uint32 { const n = twoi(4); const a: int32[n] = new int32[n](); return size<n>() + size<8>(); }