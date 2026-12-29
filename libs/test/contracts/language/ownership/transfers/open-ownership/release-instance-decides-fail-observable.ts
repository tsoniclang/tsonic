import { Arc } from "common:arc";
class Tx{n:int32;constructor(n:int32){this.n=n;}@finish commit(this:owned<Tx>):void{}}
function f<T>(m:owned<Arc<T>>,t:owned<Tx>):int32{
 {const k=move(m);}
 const n:int32=t.n;
 move(t).commit();
 return n;
}
export function run(x:int32):int32{
 let tx:Tx=new Tx(x);
 return f<int32>(new Arc<int32>(7),move(tx));
}