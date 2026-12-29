import { FunctionAst, ListType, RecordType, TypeAst, TypeReference } from "common:ast";
function count(type: TypeAst): uint32 { return is<RecordType>(type) ? type.fields.len() : is<ListType>(type) ? count(ast(type.element)) + 10 : 0; }
function fields<T>(): uint32 { return comptime(count(ast<T>())); }
function lists<T>(): uint32 { return fields<T[]>(); }
export function run(): uint32 { return fields<{ a: int32, b: string }>() * 100 + lists<{ a: int32 }>(); }