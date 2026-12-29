
function pick<N extends comptime<uint32>>(
    row: int32[N],
    index: uint32
): int32 {
    return row[index];
}

export function f(index: uint32 | null): int32 {
    const row: int32[4] = [5, 7, 9, 11];
    return pick(row, index ?? 0);
}