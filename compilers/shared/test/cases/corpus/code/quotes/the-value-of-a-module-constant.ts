import { FunctionAst, TypeAst, TypeReference } from "foreign";
function one(test: ast<(x: int32) => boolean>): uint32 { return 1; }
export const n = one(x => x > 0);
const m = one(x => x > 0);
export function run(): uint32 { return n + m + one(x => x > 0); }