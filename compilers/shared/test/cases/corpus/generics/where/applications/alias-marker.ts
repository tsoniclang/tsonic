import { comptime, where as check } from "lang:comptime";
function even(n: uint32): boolean { return n % 2 === 0; }
function half<N extends check<even, N> & comptime<uint32>>(): uint32 { return N / 2; }
export function run(): uint32 { return half<4>(); }
