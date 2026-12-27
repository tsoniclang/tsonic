class Tx { @finish end(this:owned<Tx>):void{} }
function fail():never{throw new Error("bad");}
function step(ok:boolean):int32{if(ok)return 1;return fail();}
function put(x:mut<Tx|null>,n:int32):void{if(x===null)x=new Tx();}
function swap(n:int32,x:mut<Tx|null>):void{if(x===null)x=new Tx();}
export function run(ok:boolean):void{let x:Tx|null=null;try{const n=step(ok);put(x,n);if(x!==null)move(x).end();}catch(e){}}