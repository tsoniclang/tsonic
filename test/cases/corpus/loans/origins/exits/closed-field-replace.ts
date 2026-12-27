function stop():never{throw new Error("bad");}
class Box<T extends ImplicitlyCopyable>{value:T|null;constructor(v:T){this.value=v;}}
function f(x:mut<Box<int32>>):int32{replace(x.value,x.value===null?stop():null);return x.value===null?1:2;}
export function run():int32{let x:Box<int32>=new Box<int32>(5);return f(x);}