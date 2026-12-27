function q<N extends comptime<uint32>>(): uint32 { return N; }
export function run(): uint32 { const n: uint32 = 2; return comptime(q<n>()); }