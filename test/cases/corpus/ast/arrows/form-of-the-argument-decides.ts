import { FunctionAst, TypeAst, TypeReference } from "foreign";
function by(name: string): void {}
function by(key: ast<(x: int32) => int32>): void {}
export function run(): void {
    by(1);
    by(x => { return x; });
}