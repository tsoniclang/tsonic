function first(x:mut<int32>,n:uint32):uint32{x=x*10+1;return n;}
function second(x:mut<int32>,n:uint32):uint32{x=x*10+2;return n;}
export function run():int32{let xs:int32[]=[9,2,7,5];let a:mut<Slice<int32>>=xs.slice(1,3);let n:int32=0;try{a.exchange(first(n,2),second(n,0));}catch(e){return -(n*100+a[0]*10+a[1]);}return n*100+a[0]*10+a[1];}