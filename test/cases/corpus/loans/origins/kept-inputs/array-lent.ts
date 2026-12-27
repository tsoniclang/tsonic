type Callback=()=>int32;
class Events{all:Callback[1];constructor(){this.all=[()=>0];}on(this:mut<this>,f:owned<Callback>):void{this.all[0]=move(f);}read():int32{return this.all[0]();}}
export function run():int32{const n:int32=7;let e=new Events();e.on(()=>n);return e.read();}