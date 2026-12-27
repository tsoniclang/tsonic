function stop():never{throw new Error("bad");}
function set(a:mut<int32|null>,n:int32):void{a=null;}
function f(x:mut<(int32|null)[1]>):int32{set(x[0],x[0]===null?stop():0);return x[0]===null?1:2;}
export function run():int32{let x:(int32|null)[1]=[5];return f(x);}