function stop():never{throw new Error("bad");}
function set(x:mut<int32|null>,n:int32):void{x=null;stop();}
function f(x:mut<int32|null>):int32{try{set(x,x===null?stop():0);}catch(e){return x===null?1:2;}return 3;}
export function run():int32{let x:int32|null=5;return f(x);}