import { FunctionAst, TypeAst, TypeReference } from "foreign";
function both<T>(a: ast<(x: T) => boolean>, b: ast<(x: T) => boolean>): void {}
export function run(): void { both((x: int32) => x > 1, (x: string) => x === ""); }