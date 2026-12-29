import { subtract } from "common:checked";
class Ring<N extends comptime<uint32>> { static readonly last: uint32 = subtract(N, 1); unused(a: int32[Ring.last]): uint32 {return N;} }
function use(a: Ring<0>): void {}
export function run(): uint32 { return 0; }