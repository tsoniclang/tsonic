class Ring<N extends comptime<uint32>> { static readonly size: uint32 = N * 2; make(): int32[Ring.size] { return new int32[Ring.size](); } read(v: int32[Ring.size]): uint32 { return N; } }
function f<A extends comptime<uint32>, B extends comptime<uint32>>(): uint32 { return new Ring<A>().read(new Ring<B>().make()); }
export function run(): uint32 { return f<2, 3>(); }