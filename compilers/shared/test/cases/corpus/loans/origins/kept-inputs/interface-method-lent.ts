type Callback=()=>int32;
interface Sink{on(this:mut<this>,f:owned<Callback>):void;read():int32;}
class Events implements Sink{all:Callback[];constructor(){this.all=[];}on(this:mut<this>,f:owned<Callback>):void{this.all.push(move(f));}read():int32{return this.all[0]();}}
export function run():int32{const n:int32=7;let e:Sink=new Events();e.on(()=>n);return e.read();}