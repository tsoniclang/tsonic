import { FunctionAst, TypeAst, TypeReference } from "foreign";
function o<N extends comptime<uint32>>(x: int32): int32 { return x << comptime(N); }
function t<N extends comptime<uint32>>(b: boolean): uint32 { return b ? 3 : (o<N>(1) > 0 ? 1 : 2); }
function q<M extends comptime<uint32>>(): uint32 { return comptime(M); }
function text<N extends comptime<uint32>>(b: boolean): string { return b ? "x => x" : (o<N>(1) > 0 ? "x => 1" : "x => 2"); }
export const k: uint32 = t<33>(true);
export function run(x: int32): int32 { const m: uint32 = comptime(t<33>(true)); return q<m>() === k ? code<(x: int32) => int32>({ text: text<33>(true), types: [] })(x) : 0; }