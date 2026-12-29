import { FunctionAst, TypeAst, TypeReference } from "foreign";
function where<T>(test:ast<(v:T)=>boolean>):int32{return 3;}
export function run():int32{return where<{a:int32}|{b:int32}>(x=>has<{a:int32}>(x));}