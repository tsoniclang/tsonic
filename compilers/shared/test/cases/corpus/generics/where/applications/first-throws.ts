import { comptime, where } from "lang:comptime";
function small(n: uint32): boolean { return n < 10; }
function risky(n: uint32): boolean { if (n >= 10) { throw new Error("second check"); } return true; }
function choose<N extends comptime<uint32> & where<risky, N> & where<small, N>>(): uint32 { return N; }
export function run(): uint32 { return choose<12>(); }
