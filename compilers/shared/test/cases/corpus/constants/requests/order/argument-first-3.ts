const out: uint32 = width<x>();
const x: uint32 = sel();
function sel(): uint32 { return false ? 3 : out; }
function width<N extends comptime<uint32>>(): uint32 { return N; }
export function f(): uint32 { return out; }