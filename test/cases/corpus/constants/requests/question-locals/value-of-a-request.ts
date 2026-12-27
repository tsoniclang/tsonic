function p(n: uint32): uint32 { return n; }
function un(x: uint32 | null): uint32 { return x ?? 7; }
function q<N extends comptime<uint32>>(): uint32 { return N; }
export function run(): uint32 { const x: uint32 | null = comptime(p(3)); const m: uint32 = comptime(un(x)); return q<m>(); }