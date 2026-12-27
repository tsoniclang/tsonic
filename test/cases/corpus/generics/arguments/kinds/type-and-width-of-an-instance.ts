class Box<T>{}
function probe<F extends typefn<1>,T,N extends comptime<uint32>>(value:F<T>):int32{if(!is<Box<T>>(value))return -1;return int32(1)<<N;}
export function run():int32{return probe<Box,boolean,3>(new Box<boolean>())*100+probe<Box,int32,4>(new Box<int32>());}