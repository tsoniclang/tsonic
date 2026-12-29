import { BasicType, FunctionAst, TypeAst, TypeReference } from "common:ast";
function name(t:TypeAst):string{switch(t){case is<BasicType>:return t.name;default:return "other";}}
export function run():string{return comptime(name(ast<int32>())+name(ast<int32[]>()));}