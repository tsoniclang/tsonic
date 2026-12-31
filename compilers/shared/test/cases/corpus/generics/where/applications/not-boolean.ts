import { comptime, where } from "lang:comptime";
function count(n: uint32): uint32 { return n; }
function dormant<N extends comptime<uint32> & where<count, N>>(): int32 { return 1; }
export function run(): int32 { return 0; }
