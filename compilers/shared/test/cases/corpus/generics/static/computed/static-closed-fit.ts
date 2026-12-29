const m = 8;
function size<K extends comptime<uint32>>(): uint32 { return K; }
export function run(): uint32 { const n = 3 + 1; const a: int32[8] = new int32[m](); return size<n>(); }