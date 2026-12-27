function f<N extends comptime<uint32>>(): uint32 { const x = N + 1; const y = N + 1; const a: int32[x] = new int32[y](); return N; }
export function run(): uint32 { return f<3>(); }