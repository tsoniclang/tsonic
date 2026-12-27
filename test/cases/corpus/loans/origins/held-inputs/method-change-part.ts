class Cell{n:int32;constructor(){this.n=3;}set(this:mut<this>,n:int32):void{this.n=n;}}
function change(n:mut<int32>):int32{n=8;return 1;}
export function run():int32{let x=new Cell();x.set(change(x.n));return x.n;}