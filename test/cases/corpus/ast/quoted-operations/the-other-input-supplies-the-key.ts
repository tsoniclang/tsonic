import { FunctionAst, TypeAst, TypeReference } from "foreign";
function test<T>(x:T,q:ast<(v:T)=>boolean>):int32{return 3;}
export function run():int32{const s="k";return test(s,x=>x.startsWith("k"));}