import { FunctionAst, TypeAst, TypeReference } from "foreign";
function size(): uint32 { return 31; }
function pick(x: int32[32]): int32 { return x[comptime(size())]; }
export function run(): int32 {
    const f = code<(x: int32[32]) => int32>({ text: "x => pick(x)", types: [] });
    return f(new int32[32]());
}