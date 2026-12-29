import { FunctionAst, TypeAst, TypeReference } from "foreign";
function f<T>():int32{return (()=>(()=>code<()=>int32>({text:"() => 4",types:[]}))())()();}
export function run():int32{return f<int32>();}