import { FunctionAst, TypeAst, TypeReference } from "foreign";
export function run(): int32 { return code<(x: int32) => int32>({ text: "x => x << 32", types: [] })(1); }