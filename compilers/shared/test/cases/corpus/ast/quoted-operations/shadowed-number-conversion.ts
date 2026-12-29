import { FunctionAst, TypeAst, TypeReference } from "foreign";
function where<T>(test:ast<(v:T)=>boolean>):int32{return 3;}
function int64(x:int32):int32{return x;}
export function run():int32{return where<int32>(x=>int64(x)>0);}