class Box{n:int32;constructor(n:int32){this.n=n;}}
export function run():int32{let a=new Box(3);const old=replace(a,new Box(a.n+2));return old.n*10+a.n;}