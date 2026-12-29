class Ring<N extends comptime<uint32>>  { static readonly size: uint32 = N * 2; width(): uint32 { return Ring.size; } }
function read<M extends comptime<uint32>>(ring: Ring<M>): uint32 { return ring.width(); }
export function run(): uint32 { return read<5>(new Ring<5>()); }