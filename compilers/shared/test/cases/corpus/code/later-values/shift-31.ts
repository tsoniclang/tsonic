import { FunctionAst, TypeAst, TypeReference } from "foreign";
function size(): uint32 { return 31; }
const k: uint32 = size();
export function run(): int32 {
    return code<(x: int32) => int32>({ text: "x => x << k", types: [] })(1);
}