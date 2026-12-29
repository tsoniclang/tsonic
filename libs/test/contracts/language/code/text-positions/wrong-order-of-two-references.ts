import { FunctionAst, ListType, TypeAst, TypeReference } from "common:ast";
function ref(t:TypeAst):TypeReference{if(is<ListType>(t))return t.element;throw new Error("list");}
export function run():int32{const f=code<(x:int32)=>string>({text:"<A,B>(x:A):B=>x",types:[ref(ast<string[]>()),ref(ast<int32[]>())]});return 1;}