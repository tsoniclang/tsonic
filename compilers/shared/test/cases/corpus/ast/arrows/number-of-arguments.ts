import { FunctionAst, TypeAst, TypeReference } from "foreign";
function where(first: int32, test: ast<(item: int32) => boolean>, last: string): void {}
function one(a: int32): void {}
function one(a: int32, test: ast<(x: int32) => boolean>): void {}
export function run(): void {
    where(1, x => x > 0);
    one();
    one(1, 2);
}