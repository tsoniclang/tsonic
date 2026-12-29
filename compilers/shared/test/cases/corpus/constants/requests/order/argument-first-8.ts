const v: uint32 = h();
function h(): uint32 { return 3; }
export function f(): uint32 { const slot: uint32 = false ? uint32(3) : v; return w<slot>(); }
function w<N extends comptime<uint32>>(): uint32 { return N; }