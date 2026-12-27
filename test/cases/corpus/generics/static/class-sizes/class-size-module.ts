function twice(x: uint32): uint32 { return x * 2; }
const extra: uint32 = 1;
class Ring<N extends comptime<uint32>>  { static readonly size = twice(Ring.first) + extra; static readonly first = N + 1; width(): uint32 { return Ring.size; } }
export function run(): uint32 { return new Ring<4>().width(); }