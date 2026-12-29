function apply<T>(value:owned<T>,op:(arg:owned<T>)=>int32):int32{return op(move(value));}
function first<T>(op:(arg:owned<T>)=>int32,value:owned<T>):int32{return op(move(value));}
export function run(value:int32):int32{return apply(value,(arg):int32=>arg+1)*10+first((arg)=>arg*2,value);}