import { FunctionAst, TypeAst, TypeReference } from "foreign";
function once<T>():int32{return code<()=>int32>({text:"()=>7",types:[]})();}
export function run():int32{return once<int32>()+once<int32>();}