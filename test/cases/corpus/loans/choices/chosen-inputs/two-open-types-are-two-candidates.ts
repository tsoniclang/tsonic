function pick<T,U>(x:T,y:U):borrow<T>{return x;}
export function run():int32{const n:int32=4;return pick<int32,string>(n,"key");}