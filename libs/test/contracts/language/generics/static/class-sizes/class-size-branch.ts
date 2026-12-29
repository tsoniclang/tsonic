import { subtract } from "common:checked";
class Ring<N extends comptime<uint32>> { static readonly size: uint32 = N === 0 ? 8 : subtract(N, 1); width(): uint32 { return Ring.size; } }
export function run(): uint32 { return new Ring<0>().width(); }