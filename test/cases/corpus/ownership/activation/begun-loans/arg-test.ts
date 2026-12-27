class Tx {n:int32;constructor(){this.n=1;} @finish close(this:owned<Tx>):void{}}
function stop():never{while(true){}}
function put(x:mut<Tx|null>,n:int32):void{if(x===null)x=new Tx();}
export function run(x:owned<Tx|null>):void{put(x,x===null?0:stop());}