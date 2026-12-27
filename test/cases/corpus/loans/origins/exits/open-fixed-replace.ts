function stop():never{throw new Error("bad");}
function f<T extends ImplicitlyCopyable>(x:mut<(T|null)[1]>):int32{replace(x[0],x[0]===null?stop():null);return x[0]===null?1:2;}
export function run():int32{let x:(int32|null)[1]=[5];return f<int32>(x);}