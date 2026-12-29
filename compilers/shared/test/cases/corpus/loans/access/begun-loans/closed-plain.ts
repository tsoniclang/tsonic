function stop():never{throw new Error("bad");}
function set(x:mut<int32|null>,n:int32):void{x=null;}
function f(x:mut<int32|null>):int32{set(x,x===null?stop():0);return x===null?1:2;}
export function run():int32{let x:int32|null=5;return f(x);}