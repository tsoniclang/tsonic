class Cell{n:int32;constructor(){this.n=3;}set(this:mut<this>,n:int32):void{this.n=n;}}
function take(x:owned<Cell>):int32{return x.n;}
export function run():int32{let x=new Cell();x.set(take(move(x)));return 5;}