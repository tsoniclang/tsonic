function q<N extends comptime<uint32>>(): uint32 { return N; }
class D<N extends comptime<uint32>> { size(): uint32 { return N; } }
export function run(): uint32 { const n: uint32 = 2; const m: uint32 = comptime(new D<n>().size()); return q<m>(); }