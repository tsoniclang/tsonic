function pick<T>(x:T,i:int32):borrow<int32>{return i;}
export function run():int32{const n:int32=4;return pick<int32>(n,0);}