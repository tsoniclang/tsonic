function first(x:mut<int32>,n:uint32):uint32{x=x*10+1;return n;}
function second(x:mut<int32>,n:uint32):uint32{x=x*10+2;return n;}
export function run():int32{let a:int32[2]=[2,7];let n:int32=0;try{a.exchange(first(n,1),second(n,1));}catch(e){return -(n*100+a[0]*10+a[1]);}return n*100+a[0]*10+a[1];}