const out: uint32 = width<x>();
const x = y;
const y: uint32 = z + 1;
const z: uint32 = 4;
function width<N extends comptime<uint32>>(): uint32 { return N; }
export function f(): uint32 { return out; }