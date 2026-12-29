function g(): uint32 { const e: uint32 = comptime(w<2>()); return w<e>(); }
function w<N extends comptime<uint32>>(): uint32 { return N; }
export function f(): uint32 { return g(); }