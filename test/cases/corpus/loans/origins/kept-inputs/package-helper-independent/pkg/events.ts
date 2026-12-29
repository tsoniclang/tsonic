type Callback=()=>int32;
export class Events{all:Callback[];constructor(){this.all=[];}on(this:mut<this>,f:owned<Callback>):void{this.all.push(move(f));}read():int32{return this.all[0]();}}
export function store(e:mut<Events>,f:owned<Callback>):void{e.on(move(f));}