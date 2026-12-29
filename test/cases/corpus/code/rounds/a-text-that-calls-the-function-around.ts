import { FunctionAst, TypeAst, TypeReference } from "foreign";
function count(n: int32): int32 { return code<(x: int32) => int32>({ text: "x => x === 0 ? 0 : 1 + count(x - 1)", types: [] })(n); }
export function run(): int32 { return count(3); }