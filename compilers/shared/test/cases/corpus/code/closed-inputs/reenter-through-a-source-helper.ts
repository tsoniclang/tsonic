import { FunctionAst, TypeAst, TypeReference } from "foreign";
function step(n:int32):int32{return n===0?0:code<(x:int32)=>int32>({text:"x=>step(x-1)+2",types:[]})(n);}
export function run():int32{return step(5);}