function q<N extends comptime<uint32>>(): uint32 { return N; }
export function run(): uint32 { const n: uint32 = 2; const m: uint32 = comptime(8 / (q<n>() - 2)); return q<m>(); }