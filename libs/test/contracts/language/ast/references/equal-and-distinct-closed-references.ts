import { FunctionAst, ListType, TypeAst, TypeReference } from "common:ast";
function ref(t:TypeAst):TypeReference{if(is<ListType>(t))return t.element;throw new Error("need list");}
class Key<T>{}
function same(a:TypeReference,b:TypeReference):boolean{return a.same(b);}
export function run():int32{const a=comptime(same(ref(ast<Key<int32>[]>()),ref(ast<Key<int32>[]>())));const b=comptime(same(ref(ast<Key<int32>[]>()),ref(ast<Key<string>[]>())));return (a?1:0)+(b?2:0);}