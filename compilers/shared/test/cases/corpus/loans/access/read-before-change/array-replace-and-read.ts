class Box{n:int32;constructor(n:int32){this.n=n;}}
export function run():int32{let x:int32[1]=[3];const before=replace(x[0],x[0]+4);return before*10+x[0];}