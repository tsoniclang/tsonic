import { FunctionAst, ListType, TypeAst, TypeReference } from "common:ast";
function ref(t:TypeAst):TypeReference{if(is<ListType>(t))return t.element;throw new Error("need list");}
type R={n:int32};
export function run():int32{const x={n:8};return code<(x:R)=>int32>({text:"<A>(x:A)=>x.n",types:[ref(ast<{n:int32}[]>())]})(x);}