function same<T>(x:owned<T>):T{return move(x);}
class Log{n:Atomic<int32>;constructor(){this.n=new Atomic<int32>(0);}}
class Box<N extends comptime<int32>>{log:Shared<Log>;constructor(x:Shared<Log>){this.log=copy(x);}@drop end(this:mut<Box<N>>):void{if(comptime(N===comptime(same(0))))this.log.value.n.store(1);else this.log.value.n.store(this.log.value.n.load()*10+N);}}
export function run():int32{const l=new Shared<Log>(new Log());{const a=new Box<0>(l);}{const b=new Box<3>(l);}return l.value.n.load();}