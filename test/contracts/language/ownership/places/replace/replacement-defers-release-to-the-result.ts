import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class Log{n:Atomic<int32>;constructor(){this.n=new Atomic<int32>(0);}}
class Item{log:Arc<Log>;n:int32;constructor(log:owned<Arc<Log>>,n:int32){this.log=move(log);this.n=n;}@drop close(this:mut<Item>):void{this.log.value.n.store(this.n);}}
export function run():int32{const log=new Arc<Log>(new Log());let n:int32=0;{let x=new Item(log.clone(),3);{const old=replace(x,new Item(log.clone(),7));n=log.value.n.load();}n=n*10+log.value.n.load();}return n*10+log.value.n.load();}