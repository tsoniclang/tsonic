import { FunctionAst, TypeAst, TypeReference } from "foreign";
import { adult } from "ages";
function count(q: ast<(x: int32) => boolean>): uint32 { return comptime(q.inputs.len()); }
export function run(): uint32 { return count(adult) + comptime(adult.inputs.len()); }
