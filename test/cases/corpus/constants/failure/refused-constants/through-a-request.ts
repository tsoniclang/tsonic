function p(n: uint32): uint32 { return n; }
function q<N extends comptime<uint32>>(): uint32 { return N; }
export function run(): uint32 { const a: uint32 = "x"; const m: uint32 = comptime(p(a)); return q<m>(); }