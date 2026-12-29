import { FunctionAst, TypeAst, TypeReference } from "foreign";
import { S } from "g";
function get(s: S): int32 { return s.get(); }
export function run(s: S): int32 { return code<(s: S) => int32>({ text: "s => s.get()", types: [] })(s); }