import { Index } from "common:index";
function tryIndex<N extends comptime<uint32>>(n: uint32): Index<N> | null {
    try { return Index.from<N>(n); } catch { return null; }
}
type Width = boolean;
function size(): uint32 { return 2; }
const Width: uint32 = size();
export function run(flag: boolean): int32 {
    const made: Width[Width] = [flag, flag];
    const slot: Index<Width> | null = tryIndex<Width>(1);
    return int32(made.slice(0).len()) + (made[0] ? 1 : 0) + (slot === null ? 0 : 5);
}