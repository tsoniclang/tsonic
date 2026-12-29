class Box{n:int32;constructor(n:int32){this.n=n;}}
export function run():int32{let x=new Box(3);const before=replace(x.n,x.n+4);return before*10+x.n;}