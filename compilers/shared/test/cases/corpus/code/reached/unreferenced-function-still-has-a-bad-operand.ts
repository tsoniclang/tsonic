import { FunctionAst, TypeAst, TypeReference } from "foreign";
function hidden():int32{return comptime(false?1:code<()=>int32>({text:"()=>3",types:[]})());}
export function run():int32{return 4;}