function q<N extends comptime<uint32>>(): uint32 { return N; }
function p(n: uint32): uint32 { return n; }
export function run(): uint32 { const n: uint32 = 2; const k: uint32 = comptime(p(n) + 1); const m: uint32 = comptime(q<k>() * 10); return q<m>() + q<n>(); }