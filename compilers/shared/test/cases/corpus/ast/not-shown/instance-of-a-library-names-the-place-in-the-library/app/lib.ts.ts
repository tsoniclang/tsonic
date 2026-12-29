import { FunctionAst, TypeAst, TypeReference } from "foreign";
function count(type: TypeAst): uint32 { return 1; }
export function fields<T>(): uint32 { return comptime(count(ast<T>())); }