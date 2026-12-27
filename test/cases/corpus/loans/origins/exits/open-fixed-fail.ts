function stop():never{throw new Error("stop");}
function set<T extends ImplicitlyCopyable>(a:mut<T|null>,n:int32):void{a=null;throw new Error("err");}
function f<T extends ImplicitlyCopyable>(x:mut<(T|null)[1]>):int32{try{set<T>(x[0],x[0]===null?stop():0);}catch(e){return x[0]===null?1:2;}return 3;}
export function run():int32{let x:(int32|null)[1]=[5];return f<int32>(x);}