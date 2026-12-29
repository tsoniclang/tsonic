class Box{n:int32;constructor(n:int32){this.n=n;}}
export function run():int32{let b=new Box(3);const x=move(b);return replace(b,new Box(7)).n;}