import { FunctionAst, TypeAst, TypeReference } from "foreign";
function make(s:string):int32{return code<()=>int32>({text:s,types:[]})();}
export function run():int32{return make("()=>4");}