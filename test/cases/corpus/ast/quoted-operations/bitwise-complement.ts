import { FunctionAst, TypeAst, TypeReference } from "foreign";
function where<T>(test:ast<(v:T)=>boolean>):int32{return 3;}
export function run():int32{return where<int32>(x=>~x===0);}