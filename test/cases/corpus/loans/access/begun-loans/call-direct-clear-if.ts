function stop():never {throw new Error("bad");}
function set(x:mut<int32|null>, v:int32, n:int32):void{x=null;}
function f(x:mut<int32|null>, v:int32):int32{set(x,v,x===null?stop():0);if(x===null)return 1;return 2;}
export function run():int32{const v:int32=5;let x:int32|null=v;return f(x,v);}