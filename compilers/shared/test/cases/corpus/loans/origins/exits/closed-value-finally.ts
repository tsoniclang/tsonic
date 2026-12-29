function stop():never{throw new Error("bad");}
function set(a:mut<int32|null>,n:int32):void{a=null;}
function f(x:mut<int32|null>):int32{let z:int32=0;try{set(x,x===null?stop():0);}finally{z=x===null?1:2;}return z;}
export function run():int32{let x:int32|null=5;return f(x);}