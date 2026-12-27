class Ring<N extends comptime<uint32>>  { static readonly size: uint32 = N * 2;  }
export function run(): uint32 { return Ring.size; }