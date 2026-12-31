import { wrappingSubtract } from "lang:arithmetic";
function f<N extends comptime<uint32>>(): uint32 { const a = new int32[wrappingSubtract(N, 1)](); return N; }
export function run(): uint32 { return f<0>(); }