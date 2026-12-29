import { FunctionAst, TypeAst, TypeReference } from "foreign";
function one(test: ast<(x: int32) => boolean>): void {}
export function run(): void { const f = one; }