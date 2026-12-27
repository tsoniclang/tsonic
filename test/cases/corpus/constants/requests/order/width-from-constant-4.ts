function g(): uint8 { const e = comptime(w<9>()); let x: uint8 = 1; x <<= e; return x; }
function w<N extends comptime<uint32>>(): uint32 { return N; }
export function f(): uint8 { return g(); }