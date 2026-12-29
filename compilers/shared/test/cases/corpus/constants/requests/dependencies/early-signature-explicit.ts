class Buffer<N extends comptime<uint32> = SIZE> { n:int32; constructor(){this.n=1;} size():uint32{return N;} }
const SIZE:uint32=new Buffer<4>().size();
export function run():uint32{return new Buffer().size();}