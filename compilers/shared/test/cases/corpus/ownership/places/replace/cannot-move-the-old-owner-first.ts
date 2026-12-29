class Box{n:int32;constructor(n:int32){this.n=n;}}
function id(x:owned<Box>):Box{return move(x);}
export function run():int32{let b=new Box(3);return replace(b,id(move(b))).n;}