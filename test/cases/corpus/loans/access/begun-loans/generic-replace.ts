function stop():never{throw new Error("bad");}
function set<T extends ImplicitlyCopyable>(x:mut<T|null>,n:int32):void{x=null;}
function f<T extends ImplicitlyCopyable>(x:mut<T|null>):int32{replace(x,x===null?stop():null);return x===null?1:2;}
export function run():int32{let x:int32|null=5;return f<int32>(x);}