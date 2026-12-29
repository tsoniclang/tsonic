import { FunctionAst, TypeAst, TypeReference } from "common:ast";
import { toUppercase } from "common:text";
function where<T>(test:ast<(v:T)=>boolean>):int32{return 3;}
export function run():int32{return where<string>(x=>x.toUppercase()==="A");}