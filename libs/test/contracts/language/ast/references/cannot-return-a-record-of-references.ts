import { FunctionAst, ListType, TypeAst, TypeReference } from "common:ast";
function ref(t:TypeAst):TypeReference{if(is<ListType>(t))return t.element;throw new Error("need list");}
function hold(r:TypeReference):{r:TypeReference}{return {r:r};}
export function run():int32{const x=comptime(hold(ref(ast<int32[]>())));return 0;}