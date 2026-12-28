type Callback=()=>int32;
class Events{all:Callback[];constructor(){this.all=[];}on(this:mut<this>,f:owned<Callback>):void{this.all.push(move(f));}read():int32{return this.all[0]();}}
function both(e:mut<Events>,a:owned<Callback>,b:owned<Callback>):int32{e.on(move(a));return b();}
export function run():int32{let e=new Events();const n:int32=9;return both(e,()=>7,()=>n)*10+e.read();}