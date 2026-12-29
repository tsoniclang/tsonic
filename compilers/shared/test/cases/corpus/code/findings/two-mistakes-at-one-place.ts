import { FunctionAst, TypeAst, TypeReference } from "foreign";
function f<N extends comptime<int32>>(): int32 { return code<() => int32>({ text: `() => a${N}`, types: [] })(); }
export function run(): int32 { return f<1>() + f<2>(); }