import { FunctionAst, ListType, TypeAst, TypeReference } from "common:ast";
function ref(t:TypeAst):TypeReference{if(is<ListType>(t))return t.element;throw new Error("need list");}
export function run():int32{const x=comptime(ref(ast<int32[]>()));return 0;}