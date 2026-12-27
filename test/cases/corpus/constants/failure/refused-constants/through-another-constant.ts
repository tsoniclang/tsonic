function q<N extends comptime<uint32>>(): uint32 { return N; }
export function run(): uint32 { const a: uint32 = "x"; const m: uint32 = a; return q<m>(); }