type Callback=()=>int32;
class Events{all:Callback;constructor(){this.all=()=>0;}on(this:mut<this>,f:owned<Callback>):void{replace(this.all,move(f));}read():int32{return this.all();}}
export function run():int32{const n:int32=7;let e=new Events();e.on(()=>n);return e.read();}