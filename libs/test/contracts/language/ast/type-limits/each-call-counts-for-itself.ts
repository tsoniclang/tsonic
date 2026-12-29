import { FunctionAst, TypeAst, TypeReference } from "common:ast";
function count(type: TypeAst): uint32 { return 1; }
export function run(): uint32 { return comptime(count(ast<{ a: int8, b: int16, c: int32, d: int64 }>()) + count(ast<{ a: uint8, b: uint16, c: uint32, d: uint64 }>())); }