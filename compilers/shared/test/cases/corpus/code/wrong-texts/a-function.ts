import { FunctionAst, TypeAst, TypeReference } from "foreign";
export function run(): void { const f = code<(x: int32) => int32>({ text: "function f(x: int32): int32 { return x; }", types: [] }); }