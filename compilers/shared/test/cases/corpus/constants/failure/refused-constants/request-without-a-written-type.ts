function p(n: uint32): uint32 { return n; }
function q<N extends comptime<uint32>>(): uint32 { return N; }
export function run(): uint32 { const m = comptime(p("x")); return q<m>(); }