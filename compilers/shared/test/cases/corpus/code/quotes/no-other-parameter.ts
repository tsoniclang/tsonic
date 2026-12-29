import { FunctionAst, TypeAst, TypeReference } from "foreign";
function one(test: ast<(x: int32) => boolean>): uint32 { return 1; }
export function run(): uint32 { return one(x => x > 0); }