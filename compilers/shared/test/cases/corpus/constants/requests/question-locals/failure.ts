function un(x: uint32 | null): uint32 { return x ?? 7; }
function q<N extends comptime<uint32>>(): uint32 { return N; }
export function run(): uint32 { const x: uint32 | null = 3; const m: uint32 = comptime(8 / (un(x) - 3)); return q<m>(); }