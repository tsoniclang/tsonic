class Ring<N extends comptime<uint32>> { static readonly size = N + 4; width(): uint32 { return Ring.size; } }
const w: uint32 = new Ring<4>().width();
export function run(): uint32 { return w; }