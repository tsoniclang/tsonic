import { FunctionAst, TypeAst, TypeReference } from "common:ast";
import { Map } from "common:collections";
function where<T>(test:ast<(v:T)=>boolean>):int32{return 3;}
export function run():int32{return where<Map<string,int32>>(x=>x["k"]>0);}