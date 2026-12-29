function size<K extends comptime<uint32>>(): uint32 { return K; }
function f<N extends comptime<uint32>>(): uint32 { const n = N + 1; return size<n>(); }
export function run(): uint32 { const width = f<3>(); const a = new int32[width](); let total: uint32 = 0; for (const x of a) total += 1; return total; }