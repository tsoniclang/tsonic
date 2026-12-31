import { comptime, where } from "lang:comptime";
function small(n: uint32): boolean { return n < 10; }
function risky(n: uint32): boolean { if (n >= 10) { throw new Error("second check"); } return true; }
function choose<N extends comptime<uint32> & where<small, N> & where<risky, N>>(): uint32 { return N; }
const flag = comptime(small(12));
export function run(): uint32 { if (flag) { return 0; } return choose<12>(); }
