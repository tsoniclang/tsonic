import { Index } from "common:index";
function length<N extends comptime<uint32>>(): uint32 { return N; }

function item<N extends comptime<uint32>>(i: uint32): int32 {
    const size = N * 2;
    const find = (row: int32[size]): int32 => {
        const at: Index<size> | null = Index.from<size>(i);
        if (at === null) return -1;
        return at.of(row) + int32(length<size>());
    };
    return find(new int32[size]());
}
export function read(i: uint32): int32 { return item<2>(i); }