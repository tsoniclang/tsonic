function pick<T>(x:T,i:int32):borrow<int32,i>{return i;}
export function run():int32{const n:int32=4;const i:int32=7;return pick<int32>(n,i);}