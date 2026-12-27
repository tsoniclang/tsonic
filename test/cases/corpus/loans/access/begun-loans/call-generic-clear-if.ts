function stop():never {throw new Error("bad");}
function set<T extends ImplicitlyCopyable>(x:mut<T|null>, v:T, n:int32):void{x=null;}
function f<T extends ImplicitlyCopyable>(x:mut<T|null>, v:T):int32{set<T>(x,v,x===null?stop():0);if(x===null)return 1;return 2;}
export function run():int32{const v:int32=5;let x:int32|null=v;return f<int32>(x,v);}