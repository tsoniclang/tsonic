import { FunctionAst, TypeAst, TypeReference } from "foreign";
type F = ast<(x: int32) => int32>;
class A {
    f: ast<(x: int32) => int32>;
    constructor(f: ast<(x: int32) => int32>) {}
}
interface I { find(test: ast<(x: int32) => boolean>): void; }
type G = (a: ast<(x: int32) => int32>) => void;
function result(): ast<(x: int32) => int32> { throw new Error("x"); }
function deep(a: ast<(x: int32) => int32>[]): void {}
function other(a: ast<int32>): void {}
function two(a: ast<(x: int32) => int32, int32>): void {}
function parts({ a }: ast<(x: int32) => int32>): void {}
const arrow = (a: ast<(x: int32) => int32>): void => {};