function g(): uint32 { const e = comptime(w<2>() + 1); const d = e + 1; return w<d>(); }
function w<N extends comptime<uint32>>(): uint32 { return N; }
export function f(): uint32 { return g(); }