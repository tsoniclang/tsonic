import { Index } from "common:index";
function index<N extends comptime<uint32>>(n: uint32): Index<N> | null { return Index.from<N>(n); }
export function run(n: uint32): int32 {
    const values: int32[4] = [3, 7, 9, 12];
    const slot = index<4>(n);
    if (slot === null) return -1;
    return values[slot];
}