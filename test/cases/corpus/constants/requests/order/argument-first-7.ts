const out: uint32 = helper();
function helper(): uint32 { const slot: uint32 = true ? uint32(3) : out; return w<slot>(); }
function w<N extends comptime<uint32>>(): uint32 { return N; }
export function f(): uint32 { return out; }