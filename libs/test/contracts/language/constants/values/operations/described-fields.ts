import { FunctionAst, RecordType, TypeAst, TypeReference } from "common:ast";
type Pair = { a: int32, b: string };
function fields(t: TypeAst): uint32 { return is<RecordType>(t) ? t.fields.len() : 0; }
const size = comptime(fields(ast<Pair>()));
export function run(): uint32 { return size; }