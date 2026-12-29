import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class Log{n:Atomic<int32>; constructor(){this.n=new Atomic<int32>(0);}}
class Tx{log:Arc<Log>; constructor(log:Arc<Log>){this.log=log.clone();log.value.n.store(1);} @finish end(this:owned<Tx>):void{this.log.value.n.store(0);}}
class K{log:Arc<Log>; constructor(log:Arc<Log>){this.log=log.clone();log.value.n.store(1);} @drop end(this:mut<K>):void{this.log.value.n.store(0);}}
function stop():never{while(true){}}
function put(x:mut<Tx|K|null>,n:int32,log:Arc<Log>):void{if(x===null)x=new K(log);throw new Error("failed");}
export function run():int32{const log=new Arc<Log>(new Log());{let x:Tx|K|null=null;try{put(x,x===null?0:stop(),log);}catch(e){}x=null;}return log.value.n.load();}