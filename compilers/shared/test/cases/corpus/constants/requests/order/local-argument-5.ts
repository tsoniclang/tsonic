function g(k: uint32): uint32 { const e = comptime(k); return w<e>(); }
function w<N extends comptime<uint32>>(): uint32 { return N; }
export function f(): uint32 { return g(1); }