import { comptime, where } from "lang:comptime";
function same(n: uint32, m: uint32): boolean { return n === m; }
function dormant<N extends comptime<uint32> & where<same, N>>(): int32 { return 1; }
export function run(): int32 { return 0; }
