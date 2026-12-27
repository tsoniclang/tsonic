const out = width<x>();
const x: uint32 = true ? 3 : out;
function width<N extends comptime<uint32>>(): uint32 { return N; }
export function f(): uint32 { return out; }