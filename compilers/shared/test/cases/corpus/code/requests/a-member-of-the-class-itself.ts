import { FunctionAst, TypeAst, TypeReference } from "foreign";
import { S } from "g";
export function run(s: S): int32 { return code<(s: S) => int32>({ text: "s => S.make()", types: [] })(s); }