function q<N extends comptime<uint32>>(): uint32 { return N; }
export function run(): uint32 { let m: uint32 = "x"; return q<m>(); }