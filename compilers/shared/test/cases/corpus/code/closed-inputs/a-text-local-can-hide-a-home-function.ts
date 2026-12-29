import { FunctionAst, TypeAst, TypeReference } from "foreign";
function first():int32{return 8;}
export function run():int32{return code<(x:int32)=>int32>({text:"x=>{const first=7;return first+x;}",types:[]})(5);}