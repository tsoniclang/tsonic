function length<N extends comptime<uint32>>(): uint32 { return N; }

class Ring<N extends comptime<uint32>> { static readonly size: uint32 = N * 2; }
export function bad(): uint32 { return length<Ring.size>(); }