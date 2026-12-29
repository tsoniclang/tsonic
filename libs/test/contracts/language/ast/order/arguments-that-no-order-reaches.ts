import { FunctionAst, TypeAst, TypeReference, UnionType } from "common:ast";
class Key<T> { n: int32; constructor(n: int32) { this.n = n; } }
class Other<T> { n: int32; constructor(n: int32) { this.n = n; } }
function count(type: TypeAst): uint32 { return is<UnionType>(type) ? type.members.len() : 0; }
export function run(): uint32 { return comptime(count(ast<Other<Key<Task<int32>> | Key<int32>> | Key<string>>())); }