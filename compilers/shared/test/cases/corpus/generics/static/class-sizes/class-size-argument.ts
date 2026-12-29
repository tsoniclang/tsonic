function size<K extends comptime<uint32>>(): uint32 { return K; }
class Ring<N extends comptime<uint32>>  { static readonly size: uint32 = N * 2; width(): uint32 { return size<Ring.size>(); } }
export function run(): uint32 { return new Ring<7>().width(); }