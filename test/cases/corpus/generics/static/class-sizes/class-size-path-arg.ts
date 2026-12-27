function size<K extends comptime<uint32>>(): uint32 { return K; }
class Ring<N extends comptime<uint32>>  { static readonly dimensions = { shape: { width: N + 1 } }; width(): uint32 { return size<Ring.dimensions.shape.width>(); } }
export function run(): uint32 { return new Ring<4>().width(); }