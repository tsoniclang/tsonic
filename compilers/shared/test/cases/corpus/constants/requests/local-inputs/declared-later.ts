function q<N extends comptime<uint32>>(): uint32 { return N; }
export function run(): uint32 { const m: uint32 = comptime(q<n>()); const n: uint32 = 2; return m; }