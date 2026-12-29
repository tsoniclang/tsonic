import { FunctionAst, ListType, TypeAst, TypeReference } from "common:ast";
function ref(t:TypeAst):TypeReference{if(is<ListType>(t))return t.element;throw new Error("need list");}
class Vec<N extends comptime<uint32>>{size():uint32{return N;}}
export function run():uint32{return code<()=>uint32>({text:"<A>()=>new A().size()",types:[ref(ast<Vec<3>[]>())]})();}