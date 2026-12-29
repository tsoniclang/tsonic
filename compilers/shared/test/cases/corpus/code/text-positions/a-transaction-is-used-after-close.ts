import { FunctionAst, TypeAst, TypeReference } from "foreign";
class Tx{n:int32;constructor(){this.n=4;}@finish close(this:owned<Tx>):void{}}
export function run():int32{const f=code<(tx:owned<Tx>)=>int32>({text:"tx=>{move(tx).close();return tx.n;}",types:[]});return 1;}