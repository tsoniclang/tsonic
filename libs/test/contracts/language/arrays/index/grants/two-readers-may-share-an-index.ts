import { Index } from "common:index";
function tryIndex<N extends comptime<uint32>>(n: uint32): Index<N> | null {
    try { return Index.from<N>(n); } catch { return null; }
}
function view(a: int32, b: int32): int32 { return 10 * a + b; }
export function run(n: uint32): int32 {
    const values: int32[4] = [1, 2, 3, 4];
    const slot = tryIndex<4>(n);
    if (slot === null) return 0;
    return view(values[n], slot.of(values));
}