import { FunctionAst, TypeAst, TypeReference } from "foreign";
function f(check: ast<(n: int32) => boolean>, ...v: Slice<int32>): int32 { return v[1]; }
export function run(): int32 { return f(n => n > 1, 4, 5); }