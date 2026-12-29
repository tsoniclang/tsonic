type Callback=()=>int32;
class Events{all:Callback[];constructor(){this.all=[];}on(this:mut<this>,f:owned<Callback>):void{this.all.push(move(f));}read():int32{return this.all[0]();}}
function store(e:mut<Events>,f:owned<Callback>):void{e.on(move(f));}
function one(e:mut<Events>,f:owned<Callback>):void{store(e,move(f));}
function two(e:mut<Events>,f:owned<Callback>):void{one(e,move(f));}
export function run():int32{const n:int32=7;let e=new Events();two(e,()=>n);return e.read();}