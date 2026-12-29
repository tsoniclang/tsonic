type Callback=()=>int32;
class Events{all:Callback[1];constructor(){this.all=[()=>0];}on(this:mut<this>,f:owned<Callback>):void{this.all[0]=move(f);}read():int32{return this.all[0]();}}
export function run():int32{let e=new Events();e.on(()=>7);return e.read();}