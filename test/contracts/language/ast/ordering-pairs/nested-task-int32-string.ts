import { FunctionAst, TypeAst, TypeReference } from "common:ast";
class Key<T>{n:int32;constructor(){this.n=3;}}
function count(t:TypeAst):uint32{return 1;}
export function run():uint32{return comptime(count(ast<{rows:(Key<Task<int32>> | Key<int32> | Key<string>)[]}>()));}