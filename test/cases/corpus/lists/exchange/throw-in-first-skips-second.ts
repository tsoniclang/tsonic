function fail():uint32{throw new Error("first");}
function second(x:mut<int32>,n:uint32):uint32{x=x*10+2;return n;}
export function run():int32{let a:int32[]=[4];let n:int32=0;try{a.exchange(fail(),second(n,0));}catch(e){return n*10+a[0];}return 0;}