import { subtract } from "common:checked";
function f<N extends comptime<uint32>>(): uint32 { const width = subtract(N, 1); const a = new uint32[width](); return N; }
export function run(): uint32 { return f<1>(); }