function last<N extends comptime<uint32>>(a:int32[N]):int32{return a[N-1];}
export function run():int32{return last<4>([1,2,3,4])*10+last<2>([5,6]);}