import { FunctionAst, TypeAst, TypeReference } from "foreign";
function size(): uint32 { return 31; }
const k: uint32 = size();
export function run(): int32 {
    const f = code<(x: int32[32]) => int32>({ text: "x => x[k]", types: [] });
    return f(new int32[32]());
}