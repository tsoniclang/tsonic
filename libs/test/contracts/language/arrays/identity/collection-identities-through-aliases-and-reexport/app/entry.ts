import type { Slot } from "./bridge";
import { first } from "./bridge";
type Direct = int32[2];
type Next = Slot<2>;
class Array<T, N extends comptime<uint32>> {}
class Index<N extends comptime<uint32>> {}
export function run(n: int32): int32 {
    const pair: Direct = [n, n + 4];
    const slot: Next | null = first();
    if (slot === null) return 0;
    return slot.of(pair);
}