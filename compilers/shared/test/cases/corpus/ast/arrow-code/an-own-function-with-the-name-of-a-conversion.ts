import { FunctionAst, TypeAst, TypeReference } from "foreign";
function int64(x: int32): int32 { return x; }
function w(test: ast<(x: int32) => boolean>): void {}
export function run(): void { w(x => int64(x) > 1); }