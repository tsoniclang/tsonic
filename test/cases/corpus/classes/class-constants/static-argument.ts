function q<N extends comptime<uint32>>(): uint32 { return N; }
class P { static readonly size: uint32 = 4; }
export function run(): uint32 { return q<P.size>(); }