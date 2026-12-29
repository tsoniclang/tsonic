import { FunctionAst, RecordType, TypeAst, TypeReference } from "common:ast";
function count(type: TypeAst): uint32 { return is<RecordType>(type) ? type.fields.len() : 0; }
function fields<T>(): uint32 { return comptime(count(ast<T>())); }
function lists<T>(): uint32 { return fields<T[]>(); }
export function run(): uint32 { return lists<{ a: int32 }>() + lists<{ a: int32, b: () => string }>(); }