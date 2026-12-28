type Callback=()=>int32;
class Events{all:Callback[];constructor(){this.all=[];}on(this:mut<this>,f:owned<Callback>):void{this.all.push(move(f));}read():int32{return this.all[0]();}}
async function pause():Task<int32>{return 1;}
async function later(f:owned<Callback>):Task<int32>{const x=await pause();let e=new Events();e.on(move(f));return e.read();}
export async function run():Task<int32>{const n:int32=7;return await later(()=>n);}