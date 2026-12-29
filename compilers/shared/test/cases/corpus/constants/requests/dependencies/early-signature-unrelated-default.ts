class Outer<T = int32> { item: uint32; constructor() { this.item = 2; } }
class Buffer<N extends comptime<uint32> = SIZE> { n: int32; constructor() { this.n = 1; } size(): uint32 { return N; } }
const SIZE: uint32 = new Outer().item;
export function run(): uint32 { return new Buffer().size(); }