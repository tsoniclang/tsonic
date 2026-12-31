import { comptime, where } from "lang:comptime";
function neverAllows(): boolean { return false; }
function dormant<N extends comptime<uint32> & where<neverAllows>>(): uint32 { return N; }
export function run(): int32 { return 1; }
