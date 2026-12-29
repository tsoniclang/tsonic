function g(): uint32 { const e: uint32 = c; return w<e>(); }
const c: uint32 = h();
function h(): uint32 { return 6; }
function w<N extends comptime<uint32>>(): uint32 { return N; }
export function f(): uint32 { return g(); }