import { FunctionAst, TypeAst, TypeReference } from "foreign";
function where<T>(test:ast<(v:T)=>boolean>):int32{return 3;}
class K{static [operators.add](a:K,b:K):int32{return 8;}}
export function run():int32{return where<K>(x=>x+x>0);}