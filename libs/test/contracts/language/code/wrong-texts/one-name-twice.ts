import { FunctionAst, RecordType, TypeAst, TypeReference } from "common:ast";
type Pair = { a: int32, b: int32 };
function refer(type: TypeAst, position: uint32): TypeReference { if (!is<RecordType>(type)) throw new Error("no record"); return type.fields[position].type; }
export function run(): void { const f = code<(x: int32) => int32>({ text: "<A, A>(x) => x", types: [refer(ast<Pair>(), 0), refer(ast<Pair>(), 1)] }); }