class Box{n:int32;constructor(n:int32){this.n=n;}}
export function run():int32{let v:int32=3;let x:mut<int32>=v;const before=replace(x,x+4);return before*10+x;}