class Cell{n:int32;constructor(){this.n=3;}set(this:mut<this>,n:int32):void{this.n=n;}}
function update(x:mut<Cell>):int32{x.n=6;return 8;}
export function run():int32{let x=new Cell();x.set(update(x));return x.n;}