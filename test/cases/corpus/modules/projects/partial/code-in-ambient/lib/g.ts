import { FunctionAst, TypeAst, TypeReference } from "foreign";
import { code } from "lang:comptime";
export function run(): int32 { return code<(x: int32) => int32>({ text: "x => missing", types: [] })(1); }