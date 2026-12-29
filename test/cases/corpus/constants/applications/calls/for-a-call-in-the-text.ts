import { FunctionAst, TypeAst, TypeReference } from "foreign";
function t<N extends comptime<uint32>>(skip: boolean): uint32 { if (skip) return 1; return uint32(1) << comptime(N); }
export function run(): int32 { return code<(x: int32) => int32>({ text: t<33>(true) === 1 ? "x => x" : "x => x + 1", types: [] })(2); }