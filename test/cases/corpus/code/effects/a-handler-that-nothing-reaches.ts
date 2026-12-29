import { FunctionAst, TypeAst, TypeReference } from "foreign";
function f(x: int32): int32 { try { return code<(x: int32) => int32>({ text: "x => x", types: [] })(x); } catch { return 9; } }
export function run(): int32 { return f(3); }