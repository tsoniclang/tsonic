import { comptime, where } from "lang:comptime";
function even(n: uint32): boolean { return n % 2 === 0; }
type Count<N extends comptime<uint32> & where<even, N> = 4> = int32;
export function run(): int32 { const a: Count = 2; const b: Count<8> = 6; return a + b; }
