function un(x: uint32 | null): uint32 { return x ?? 7; }
function q<N extends comptime<uint32>>(): uint32 { return N; }
function drop(x: owned<uint32 | null>): void {}
export function run(): uint32 { const x: uint32 | null = 3; drop(move(x)); const m: uint32 = comptime(un(x)); return q<m>(); }