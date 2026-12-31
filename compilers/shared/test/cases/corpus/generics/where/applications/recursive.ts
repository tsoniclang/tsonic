import { comptime, where } from "lang:comptime";
function even(n: uint32): boolean { if (n === 0) { return true; } return !even(n - 1); }
function choose<N extends comptime<uint32> & where<even, N>>(): uint32 { return N; }
export function run(): uint32 { return choose<8>(); }
