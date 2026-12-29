import { FunctionAst, TypeAst, TypeReference } from "foreign";
function count(type: TypeAst): uint32 { return 1; }
function fields<T>(): uint32 { return comptime(count(ast<{ f: () => T }>()) + count(ast<{ f: () => int32 }>())); }
export function run(): uint32 { return fields<string>(); }