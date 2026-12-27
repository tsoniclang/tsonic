function make(): { n: uint32 } { return { n: 4 }; }
function p(n: uint32): uint32 { return n; }
function q<N extends comptime<uint32>>(): uint32 { return N; }
export function run(): uint32 { const x = comptime(make()); const m: uint32 = comptime(p(x.n)); return q<m>(); }