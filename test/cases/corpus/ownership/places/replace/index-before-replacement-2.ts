function first(x:mut<int32>,n:uint32):uint32{x=x*10+1;return n;}
function next(n:mut<int32>):int32{n=n*10+2;return 7;}
export function run():int32{let a:int32[]=[3];let n:int32=0;try{const old=replace(a[first(n,2)],next(n));return n*100+old*10+a[0];}catch(e){return n*10+a[0];}}