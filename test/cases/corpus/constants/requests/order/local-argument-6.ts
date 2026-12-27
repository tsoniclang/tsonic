function g<M extends comptime<uint32>>(): uint32 { const e = comptime(w<M>()); return w<e>(); }
function w<N extends comptime<uint32>>(): uint32 { return N; }
export function f(): uint32 { return g<3>(); }