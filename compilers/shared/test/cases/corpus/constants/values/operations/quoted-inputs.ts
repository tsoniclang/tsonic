import { FunctionAst, TypeAst, TypeReference } from "foreign";
function inputs(f: ast<(x: int32) => boolean>): uint32 { return comptime(f.inputs.len()); }
const size = inputs(x => x > 0);
export function run(): uint32 { return size; }