import { comptime, where } from "lang:comptime";
function positive(n: uint32): boolean { return n > 0; }
function dormant<N extends comptime<uint32> & where<positive, N, N>>(): int32 { return 1; }
export function run(): int32 { return 0; }
