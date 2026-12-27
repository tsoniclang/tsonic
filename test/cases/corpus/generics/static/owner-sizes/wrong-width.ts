class Ring<N extends comptime<uint32>> {
    static readonly size = N * 2;
    read(row: int32[Ring.size]): uint32 { return row.slice(0).count; }
}
export function bad(): uint32 {
    const row: int32[3] = [1, 2, 3];
    return new Ring<2>().read(row);
}