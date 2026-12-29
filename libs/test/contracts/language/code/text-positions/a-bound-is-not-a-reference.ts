import { FunctionAst, ListType, TypeAst, TypeReference } from "common:ast";
function ref(t:TypeAst):TypeReference{if(is<ListType>(t))return t.element;throw new Error("list");}
export function run():int32{const f=code<(x:int32)=>int32>({text:"<A extends int32>(x:A)=>x",types:[ref(ast<int32[]>())]});return 1;}