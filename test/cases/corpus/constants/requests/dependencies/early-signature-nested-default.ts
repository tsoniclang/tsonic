class Buffer<N extends comptime<uint32> = SIZE> { n: int32; constructor() { this.n = 1; } size(): uint32 { return N; } }
class Outer<T = Buffer> { item: uint32; constructor() { this.item = 2; } }
const SIZE: uint32 = new Outer().item;
export function run(): uint32 { return SIZE; }