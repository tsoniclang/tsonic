function size(): uint32 { return 32; }
function f<T>(x: int32[32]): int32 { const a: uint32 = comptime(size()); const h: (v: int32[32]) => int32 = v => v[a]; return h(x); }
export function run(): int32 { return f<string>(new int32[32]()); }