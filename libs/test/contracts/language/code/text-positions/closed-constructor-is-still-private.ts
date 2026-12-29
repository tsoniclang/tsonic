import { FunctionAst, ListType, TypeAst, TypeReference } from "common:ast";
class Secret{private constructor(){}}
function ref(t:TypeAst):TypeReference{if(is<ListType>(t))return t.element;throw new Error("list");}
export function run():int32{const f=code<()=>Secret>({text:"<A>()=>new A()",types:[ref(ast<Secret[]>())]});return 1;}