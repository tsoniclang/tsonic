import { FunctionAst, TypeAst, TypeReference } from "foreign";
function helper(): int32 { return code<() => int32>({ text: "() => 4", types: [] })(); }
const n: int32 = helper();
export function run(): int32 { return n; }