function q<N extends comptime<uint32>>(): uint32 { return N; }
export function run(): uint32 { let n: uint32 = 2; const m: uint32 = comptime(q<n>()); return m; }