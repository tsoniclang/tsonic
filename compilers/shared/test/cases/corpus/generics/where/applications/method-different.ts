import { comptime, where } from "lang:comptime";
function even(n: uint32): boolean { return n % 2 === 0; }
interface Measure { size<N extends comptime<uint32> & where<even, N>>(): uint32; }
function other(n: uint32): boolean { return n % 2 === 0; }
class Four implements Measure {
    size<M extends comptime<uint32> & where<other, M>>(): uint32 { return M; }
}
export function run(): uint32 { return new Four().size<4>(); }
