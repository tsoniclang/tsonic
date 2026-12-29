import { Index } from "common:index";
function twice(n: int32): int32 { return n * 2; }

export function find(i: uint32): int32 {
    const size = twice(2);
    const left: int32[size] = [1, 2, 4, 8];
    const at: Index<size> | null = Index.from<size>(i);
    if (at === null) return -1;
    return at.of(left);
}