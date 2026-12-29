class Ring<N extends comptime<uint32>> { static readonly empty = N === 0; width(): uint32 { return Ring.empty ? 0 : 8; } }
export function run(): uint32 { return new Ring<4>().width(); }