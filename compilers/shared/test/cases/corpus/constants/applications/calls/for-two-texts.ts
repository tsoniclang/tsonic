import { FunctionAst, TypeAst, TypeReference } from "foreign";
function o<N extends comptime<uint32>>(x: int32): int32 { return x << comptime(N); }
function text<N extends comptime<uint32>>(b: boolean): string { return b ? "x => x" : (o<N>(1) > 0 ? "x => 1" : "x => 2"); }
export function run(x: int32): int32 { return code<(x: int32) => int32>({ text: text<33>(true), types: [] })(x) + code<(x: int32) => int32>({ text: text<33>(true), types: [] })(x); }