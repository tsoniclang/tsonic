function stop():never{throw new Error("stop");}
class Box<T extends ImplicitlyCopyable>{value:T|null;constructor(v:T){this.value=v;}}
function set(a:mut<int32|null>,n:int32):void{a=null;throw new Error("err");}
function f(x:mut<Box<int32>>):int32{try{set(x.value,x.value===null?stop():0);}catch(e){return x.value===null?1:2;}return 3;}
export function run():int32{let x:Box<int32>=new Box<int32>(5);return f(x);}