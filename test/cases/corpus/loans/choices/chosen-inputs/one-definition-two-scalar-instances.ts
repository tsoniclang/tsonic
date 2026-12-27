function pick<T>(x:T,i:uint32):borrow<T>{return x;}
export function run():int32{const n:int32=4;const s="x";return pick<int32>(n,0)+(pick<string>(s,1)==="x"?1:0);}