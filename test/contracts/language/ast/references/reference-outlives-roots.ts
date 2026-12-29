import { BasicType, FunctionAst, ListType, TypeAst, TypeReference } from "common:ast";
function ref(t:TypeAst):TypeReference{if(is<ListType>(t))return t.element;throw new Error("need list");}
function name(t:TypeAst):string{if(is<BasicType>(t))return t.name;throw new Error("need basic");}
type Label=string;
function both(a:TypeReference,b:TypeReference):string{return a.same(b)?name(ast(a))+name(ast(b)):"wrong";}
export function run():string{return comptime(both(ref(ast<Label[]>()),ref(ast<string[]>())));}