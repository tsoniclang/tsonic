class Log{n:Atomic<int32>; constructor(){this.n=new Atomic<int32>(0);}}
class Tx{log:Shared<Log>; constructor(log:Shared<Log>){this.log=copy(log);log.value.n.store(1);} @finish end(this:owned<Tx>):void{this.log.value.n.store(0);}}
class K{log:Shared<Log>; constructor(log:Shared<Log>){this.log=copy(log);log.value.n.store(1);} @drop end(this:mut<K>):void{this.log.value.n.store(0);}}
function stop():never{while(true){}}
function put(x:mut<Tx|K|null>,n:int32,log:Shared<Log>):void{if(x===null)x=new K(log);throw new Error("failed");}
export function run():int32{const log=new Shared<Log>(new Log());{let x:Tx|K|null=null;try{put(x,x===null?0:stop(),log);}catch(e){}x=null;}return log.value.n.load();}