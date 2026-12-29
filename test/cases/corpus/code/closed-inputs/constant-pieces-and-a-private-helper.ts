import { FunctionAst, TypeAst, TypeReference } from "foreign";
const head="(x:int32)=>";
function more(x:int32):int32{return x+1;}
export function run():int32{return code<(x:int32)=>int32>({text:head+"more(x) /*end*/",types:[]})(4);}