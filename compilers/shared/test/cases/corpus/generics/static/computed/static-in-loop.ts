function size<K extends comptime<uint32>>(): uint32 { return K; }
function f<N extends comptime<uint32>>(): uint32 { let total: uint32 = 0; for (let i = 0; i < 2; i += 1) { const width = N * 2; total += size<width>(); } return total; }
export function run(): uint32 { return f<3>(); }