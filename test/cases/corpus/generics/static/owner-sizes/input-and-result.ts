class Ring<N extends comptime<uint32>> {
    static readonly size = N * 2;
    echo(a: owned<int32[Ring.size]>): int32[Ring.size] { return move(a); }
}
export function small(): int32 {
    const row: int32[2] = new Ring<1>().echo([3, 4]);
    return row[0] + row[1];
}
export function large(): int32 {
    const row: int32[8] = new Ring<4>().echo([1, 2, 3, 4, 5, 6, 7, 8]);
    return row[0] + row[7];
}