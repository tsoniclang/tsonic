function stop():never {throw new Error("bad");}
function set<T extends ImplicitlyCopyable>(x:mut<int32|null>, v:int32, n:int32):void{x=v;}
function f<T extends ImplicitlyCopyable>(x:mut<int32|null>, v:int32):int32{set<T>(x,v,x!==null?stop():0);if(x!==null)return 1;return 2;}
export function run():int32{const v:int32=5;let x:int32|null=null;return f<int32>(x,v);}