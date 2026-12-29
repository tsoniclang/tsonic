class Cell{n:int32;constructor(){this.n=3;}set(this:mut<this>,n:int32):void{this.n=n;}}
export function run():int32{let x=new Cell();x.set(x.n+4);return x.n;}