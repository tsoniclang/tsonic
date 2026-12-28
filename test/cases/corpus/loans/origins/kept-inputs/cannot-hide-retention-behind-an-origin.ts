type Callback=()=>int32;
class Events{all:Callback[];constructor(){this.all=[];}on(this:mut<this>,f:owned<Callback>):void{this.all.push(move(f));}read():int32{return this.all[0]();}}
function put(e:mut<Events>,f:owned<Callback>):origins<Callback,f>{e.on(move(f));return ()=>0;}
export function run():int32{const g:(e:mut<Events>,f:owned<Callback>)=>origins<Callback,f>=put;return 1;}