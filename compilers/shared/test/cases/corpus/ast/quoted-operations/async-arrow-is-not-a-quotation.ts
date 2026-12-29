import { FunctionAst, TypeAst, TypeReference } from "foreign";
function q(f: ast<(x: int32) => boolean>): void {}
export function run(): void { q(async x => true); }