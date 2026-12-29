import { Index } from "common:index";
function tryIndex<N extends comptime<uint32>>(n: uint32): Index<N> | null {
    try { return Index.from<N>(n); } catch { return null; }
}
export type {Index as Slot};
export function first(): Index<2> | null {
    return tryIndex<2>(1);
}