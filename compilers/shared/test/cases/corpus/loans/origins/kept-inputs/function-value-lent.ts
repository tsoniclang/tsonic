type Callback=()=>int32;
class Events{all:Callback[];constructor(){this.all=[];}on(this:mut<this>,f:owned<Callback>):void{this.all.push(move(f));}read():int32{return this.all[0]();}}
function store(e:mut<Events>,f:owned<Callback>):void{e.on(move(f));}
export function run():int32{const n:int32=7;let e=new Events();const put:(e:mut<Events>,f:owned<Callback>)=>void=store;put(e,()=>n);return e.read();}