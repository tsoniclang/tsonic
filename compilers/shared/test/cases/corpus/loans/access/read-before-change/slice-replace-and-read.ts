class Box{n:int32;constructor(n:int32){this.n=n;}}
export function run():int32{let a:int32[]=[3];let x:mut<Slice<int32>>=a.slice(0);const before=replace(x[0],x[0]+4);return before*10+x[0];}