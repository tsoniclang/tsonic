class Box{n:int32;constructor(n:int32){this.n=n;}}
function side(n:mut<int32>):Box{n=7;return new Box(2);}
export function run():int32{let b=new Box(3);return replace(b,side(b.n)).n;}