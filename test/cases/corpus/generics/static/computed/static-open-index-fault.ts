function f<N extends comptime<uint32>>(): uint32 { const width = N + 1; const a = new uint32[width](); return a[3]; }
export function run(): uint32 { return f<5>() + f<2>(); }