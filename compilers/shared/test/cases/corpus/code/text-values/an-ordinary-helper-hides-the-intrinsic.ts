import { FunctionAst, TypeAst, TypeReference } from "foreign";
function ast(x:int32):int32{return x+1;}
export function run():int32{return code<(n:int32)=>int32>({text:"x=>ast(x)",types:[]})(6);}