import { FunctionAst, TypeAst, TypeReference } from "foreign";
export function run():int32{const f=code<(x:int32)=>int32>({text:"x=>{yield x;return 1;}",types:[]});return 1;}