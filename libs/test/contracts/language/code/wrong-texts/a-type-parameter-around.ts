import { FunctionAst, RecordType, TypeAst, TypeReference } from "common:ast";
type Pair = { a: int32, b: int32 };
function refer(type: TypeAst, position: uint32): TypeReference { if (!is<RecordType>(type)) throw new Error("no record"); return type.fields[position].type; }
function f<A>(): int32 { return code<() => int32>({ text: "<A>() => 1", types: [refer(ast<Pair>(), 0)] })(); }
export function run(): int32 { return f<string>(); }