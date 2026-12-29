class Ring<N extends comptime<uint32>>  { static readonly size = N * 2; width(): uint32 { return Ring.size; } }
export function run(): uint32 { return new Ring<5>().width(); }