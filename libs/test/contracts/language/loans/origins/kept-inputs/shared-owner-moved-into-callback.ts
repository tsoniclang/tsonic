import { Arc } from "common:arc";
type Callback=()=>int32;
class Events{all:Callback[];constructor(){this.all=[];}on(this:mut<this>,f:owned<Callback>):void{this.all.push(move(f));}read():int32{return this.all[0]();}}
export function run():int32{let e=new Events();const n=new Arc<int32>(7);e.on(move(()=>n.value));return e.read();}