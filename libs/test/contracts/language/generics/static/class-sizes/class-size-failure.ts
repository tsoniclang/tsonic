import { subtract } from "common:checked";
class Ring<N extends comptime<uint32>>  { static readonly last: uint32 = subtract(N, 1); make(): int32[Ring.last] { return new int32[Ring.last](); } width(): uint32 { return N; } }
export function run(): uint32 { return new Ring<0>().width(); }