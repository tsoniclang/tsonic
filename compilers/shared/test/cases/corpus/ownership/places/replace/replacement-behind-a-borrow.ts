class Box{n:int32;constructor(n:int32){this.n=n;}}
class Slot{b:Box;constructor(){this.b=new Box(3);}take(this:mut<this>,n:owned<Box>):Box{return replace(this.b,move(n));}}
export function run():int32{let x=new Slot();const old=x.take(new Box(9));return old.n*10+x.b.n;}