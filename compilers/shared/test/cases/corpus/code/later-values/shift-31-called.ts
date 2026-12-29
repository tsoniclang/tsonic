import { FunctionAst, TypeAst, TypeReference } from "foreign";
function size(): uint32 { return 31; }
function shift(x: int32): int32 { return x << comptime(size()); }
export function run(): int32 {
    return code<(x: int32) => int32>({ text: "x => shift(x)", types: [] })(1);
}