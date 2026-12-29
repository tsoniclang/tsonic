import { FunctionAst, TypeAst, TypeReference } from "foreign";
function echo(n:int32):int32{return n*3;}
export function run():int32{const f=code<(x:int32)=>int32>({text:"x=>echo(x)",types:[]});const g=code<(x:int32)=>int32>({text:"x=>echo(x)",types:[]});return f(1)+g(2);}