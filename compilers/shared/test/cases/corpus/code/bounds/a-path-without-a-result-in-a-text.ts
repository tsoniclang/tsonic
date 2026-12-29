import { FunctionAst, TypeAst, TypeReference } from "foreign";
export function run(): int32 { return code<(x: int32) => int32>({ text: "x => { if (x > 1) return 2; }", types: [] })(1); }