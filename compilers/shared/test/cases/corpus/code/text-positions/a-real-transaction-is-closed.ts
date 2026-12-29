import { FunctionAst, TypeAst, TypeReference } from "foreign";
class Tx{n:int32;constructor(){this.n=4;}@finish close(this:owned<Tx>):void{}}
export function run():int32{const f=code<(tx:owned<Tx>)=>int32>({text:"tx=>{const n=tx.n+0;move(tx).close();return n;}",types:[]});return f(new Tx());}