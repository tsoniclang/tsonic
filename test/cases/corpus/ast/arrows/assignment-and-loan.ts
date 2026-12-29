import { FunctionAst, TypeAst, TypeReference } from "foreign";
function one(test: ast<(x: int32) => boolean>): void { test = test; }
function lent(a: string, test: ast<(x: int32) => boolean>): borrow<string, test> { return a; }