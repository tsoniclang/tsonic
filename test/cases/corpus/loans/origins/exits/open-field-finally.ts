function stop():never{throw new Error("bad");}
class Box<T extends ImplicitlyCopyable>{value:T|null;constructor(v:T){this.value=v;}}
function set<T extends ImplicitlyCopyable>(a:mut<T|null>,n:int32):void{a=null;}
function f<T extends ImplicitlyCopyable>(x:mut<Box<T>>):int32{let z:int32=0;try{set<T>(x.value,x.value===null?stop():0);}finally{z=x.value===null?1:2;}return z;}
export function run():int32{let x:Box<int32>=new Box<int32>(5);return f<int32>(x);}