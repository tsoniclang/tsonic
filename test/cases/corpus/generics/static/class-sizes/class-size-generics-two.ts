class Ring<T, N extends comptime<uint32>> { static readonly size = N * 2; width(): uint32 { return Ring.size; } }
export function run(): uint32 { return new Ring<int32,4>().width(); }