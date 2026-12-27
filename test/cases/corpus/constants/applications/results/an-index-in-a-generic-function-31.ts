function size(): uint32 { return 31; }
const k: uint32 = size();
function f<T>(x: int32[32]): int32 { return x[k]; }
export function run(): int32 { return f<string>(new int32[32]()); }