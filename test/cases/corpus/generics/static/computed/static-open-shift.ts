function f<N extends comptime<uint32>>(): uint32 { const w = N + 1; const a = new int32[w](); return uint32(1) << w; }
export function run(): uint32 { return f<2>(); }