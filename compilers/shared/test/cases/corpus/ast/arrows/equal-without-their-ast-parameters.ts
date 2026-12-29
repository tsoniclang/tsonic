import { FunctionAst, TypeAst, TypeReference } from "foreign";
function one(test: ast<(x: int32) => boolean>): void {}
function one(test: ast<(x: string) => boolean>): void {}
function two(a: int32, test: ast<(x: int32) => boolean>): void {}
function two(test: ast<(x: int32) => boolean>, a: int32): void {}