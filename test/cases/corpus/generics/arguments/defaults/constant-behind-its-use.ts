class Outer<T = Buffer> { item: T; constructor(item: owned<T>) { this.item = move(item); } }
class Buffer<N extends comptime<uint32> = SIZE> { constructor() {} size(): uint32 { return N; } }
const SIZE: uint32 = 3;
export function run(): uint32 { const o: Outer<Buffer<3>> = new Outer(new Buffer()); return o.item.size(); }