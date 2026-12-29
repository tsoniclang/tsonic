import { subtract } from "common:checked";
function f<N extends comptime<uint32>>(): uint32 { if (N === 0) return 0; const a = new int32[subtract(N, 1)](); let total: uint32 = 0; for (const x of a) total += 1; return total; }
export function run(): uint32 { return f<4>() + f<0>(); }