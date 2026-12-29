import { Index } from "common:index";
export function none(n: uint32): void {
    const empty = new Index<0>[0]();
    Index.from<0>(n);
}
export function read(n: uint32): int32 {
    const data: int32[4] = [1, 2, 3, 4];
    const slot = Index.from<4>(n);
    return slot.of(data);
}
export function ordinary(n: uint32): int32 {
    const data: int32[4] = [1, 2, 3, 4];
    return data[n];
}