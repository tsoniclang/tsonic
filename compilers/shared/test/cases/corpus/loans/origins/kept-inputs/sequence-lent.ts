type Callback=()=>int32;
class Events{all:Callback[];constructor(){this.all=[];}on(this:mut<this>,f:owned<Callback>):void{this.all.push(move(f));}read():int32{return this.all[0]();}}
function* later(f:owned<Callback>):Sequence<int32>{let e=new Events();e.on(move(f));yield e.read();}
export function run():int32{const n:int32=7;let n1:int32=0;for(const x of later(()=>n))n1+=x;return n1;}