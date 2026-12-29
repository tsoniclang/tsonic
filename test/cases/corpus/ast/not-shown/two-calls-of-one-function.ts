import { FunctionAst, TypeAst, TypeReference } from "foreign";
function count(type: TypeAst): uint32 { return 1; }
export function run(): uint32 { return comptime(count(ast<{ x: Task<int32> }>()) + count(ast<{ y: Sequence<string> }>())); }