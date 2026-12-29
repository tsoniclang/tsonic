interface Slot{read():int32;set(this:mut<this>,n:int32):void;}
class Cell implements Slot{read():int32{return this.n;}n:int32;constructor(){this.n=3;}set(this:mut<this>,n:int32):void{this.n=n;}}
function set(x:mut<Slot>):int32{x.set(8);return 5;}
export function run():int32{let x:Slot=new Cell();x.set(set(x));return x.read();}