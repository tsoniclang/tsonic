import { FunctionAst, ListType, TypeAst, TypeReference } from "common:ast";
function ref(t:TypeAst):TypeReference{if(is<ListType>(t))return t.element;throw new Error("need list");}
export function run():int32{return code<(x:int32)=>int32>({text:"<A,B>(x:A):B=>x+1",types:[ref(ast<int32[]>()),ref(ast<int32[]>())]})(5);}