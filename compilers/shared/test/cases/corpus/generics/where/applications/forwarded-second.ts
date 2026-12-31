import { comptime, where } from "lang:comptime";
function even(n: uint32): boolean { return n % 2 === 0; }
type Count<N extends comptime<uint32> & where<even, N>> = int32;
function sum<A extends comptime<uint32>, B extends comptime<uint32>>(): int32 {
    const a: Count<A> = 1;
    const b: Count<B> = 2;
    return a + b;
}
export function run(): int32 { return sum<2, 7>(); }
