import { FunctionAst, TypeAst, TypeReference } from "foreign";
export function run(): int32 { return code<(x: int32) => int32>({ text: "x => x + missing", types: [] })(1); }