import { FunctionAst, TypeAst, TypeReference } from "foreign";
export function run(): int32 { return code<() => int32>({ text: code<() => string>({ text: "() => ''", types: [] })(), types: [] })(); }