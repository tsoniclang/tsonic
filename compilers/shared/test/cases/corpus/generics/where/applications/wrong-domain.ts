import { comptime, where } from "lang:comptime";
function text(n: string): boolean { return n !== ""; }
function dormant<N extends comptime<uint32> & where<text, N>>(): int32 { return 1; }
export function run(): int32 { return 0; }
