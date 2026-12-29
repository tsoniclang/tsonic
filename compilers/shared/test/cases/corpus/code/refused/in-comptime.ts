import { FunctionAst, TypeAst, TypeReference } from "foreign";
export function run(): int32 { return comptime(code<() => int32>({ text: "() => 4", types: [] })()); }