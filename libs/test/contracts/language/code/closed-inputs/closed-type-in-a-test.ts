import { FunctionAst, ListType, TypeAst, TypeReference } from "common:ast";
function ref(t:TypeAst):TypeReference{if(is<ListType>(t))return t.element;throw new Error("need list");}
class Cat{} class Dog{}
export function run():int32{const f=code<(x:Cat|Dog)=>int32>({text:"<A>(x)=>is<A>(x)?7:2",types:[ref(ast<Cat[]>())]});return f(new Cat())*10+f(new Dog());}