import { subtract } from "common:checked";
class Ring<N extends comptime<uint32>> { static readonly last: uint32 = subtract(N, 1); width(): uint32 { return N; } unused(): uint32 { return Ring.last; } }
export function run(): uint32 { return new Ring<0>().width(); }