function un(x: uint32 | null): uint32 { return comptime(x) ?? 7; }
function q<N extends comptime<uint32>>(): uint32 { return N; }
function run(): uint32 { const m: uint32 = comptime(un(3)); return q<m>(); }