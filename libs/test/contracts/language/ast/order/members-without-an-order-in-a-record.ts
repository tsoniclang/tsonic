import { FunctionAst, TypeAst, TypeReference } from "common:ast";
class Key<T> { n: int32; constructor(n: int32) { this.n = n; } }
function count(type: TypeAst): uint32 { return 1; }
export function run(): uint32 { return comptime(count(ast<{ a: string, b: (Key<Task<int32>> | Key<int32>)[] }>())); }