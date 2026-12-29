function q<N extends comptime<uint32>>(): uint32 { return N; }
export function run(): uint32 { const a: uint32 = comptime(q<b>()); const b: uint32 = comptime(q<a>()); return b; }