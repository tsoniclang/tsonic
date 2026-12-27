function stop():never{throw new Error("bad");}
function set<T extends ImplicitlyCopyable>(a:mut<T|null>,n:int32):void{a=null;}
function f<T extends ImplicitlyCopyable>(x:mut<T|null>):int32{let z:int32=0;try{set<T>(x,x===null?stop():0);}finally{z=x===null?1:2;}return z;}
export function run():int32{let x:int32|null=5;return f<int32>(x);}