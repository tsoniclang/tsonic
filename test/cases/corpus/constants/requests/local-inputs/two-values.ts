function p(n: uint32): uint32 { return n; }
function q<N extends comptime<uint32>>(): uint32 { return N; }
export function run(): uint32 { const a: uint32 = comptime(p(b)); const b: uint32 = comptime(p(a)); return q<b>(); }