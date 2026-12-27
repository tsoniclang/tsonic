function put(a:mut<int32>,v:int32):borrow<int32,v>{a=v;return v;}
export function run():int32{let x:int32=3;put(x,x);return x;}