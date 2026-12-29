import { FunctionAst, TypeAst, TypeReference } from "foreign";
const n: int32 = code<() => int32>({ text: "() => 4", types: [] })();
export function run(): int32 { return n; }