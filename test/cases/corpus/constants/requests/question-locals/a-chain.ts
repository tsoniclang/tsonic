function un(x: uint32 | null): uint32 { return x ?? 7; }
function p(n: uint32): uint32 { return n; }
function q<N extends comptime<uint32>>(): uint32 { return N; }
export function run(): uint32 { const x: uint32 | null = 3; const m: uint32 = comptime(un(x)); const k: uint32 = comptime(p(m) + un(x)); return q<k>(); }