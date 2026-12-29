import { FunctionAst, ListType, TypeAst, TypeReference } from "common:ast";
class Box<T>{n:T;constructor(n:owned<T>){this.n=move(n);}}
function ref(t:TypeAst):TypeReference{if(is<ListType>(t))return t.element;throw new Error("list");}
export function run():int32{const f=code<(x:int32)=>Box<int32>>({text:"<A>(x)=>new A<int32>(x)",types:[ref(ast<Box<int32>[]>())]});return 1;}