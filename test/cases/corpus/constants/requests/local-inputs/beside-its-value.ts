function q<N extends comptime<uint32>>(): uint32 { return N; }
function p(n: uint32): uint32 { return n; }
export function run(): uint32 { const n: uint32 = 2; const m: uint32 = comptime(q<n>() * 10 + p(n)); return q<m>(); }