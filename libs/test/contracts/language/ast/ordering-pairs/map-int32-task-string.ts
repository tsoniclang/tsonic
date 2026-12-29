import { FunctionAst, TypeAst, TypeReference } from "common:ast";
import { Map } from "common:collections";
class Key<T>{n:int32;constructor(){this.n=3;}}
function count(t:TypeAst):uint32{return 1;}
export function run():uint32{return comptime(count(ast<Map<string,Key<int32> | Key<Task<int32>> | Key<string>>>()));}