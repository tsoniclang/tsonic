function stop():never{throw new Error("bad");}
function set<T extends ImplicitlyCopyable>(a:mut<T|null>,n:int32):void{a=null;}
function f<T extends ImplicitlyCopyable>(x:mut<(T|null)[1]>):int32{let z:int32=0;try{set<T>(x[0],x[0]===null?stop():0);}finally{z=x[0]===null?1:2;}return z;}
export function run():int32{let x:(int32|null)[1]=[5];return f<int32>(x);}