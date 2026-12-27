function size<K extends comptime<uint32>>(): uint32 { return K; }
class Ring<N extends comptime<uint32>> { static readonly size = size<N>() * 2; width(): uint32 { return Ring.size; } }
export function run(): uint32 { return new Ring<4>().width(); }