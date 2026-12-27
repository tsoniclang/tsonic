class Ring<N extends comptime<uint32>> {
    static readonly size: uint32 = N * 2;
    readonly row: int32[Ring.size];
    constructor() { this.row = new int32[Ring.size](); }
    copyRow(): int32[Ring.size] { return new int32[Ring.size](); }
}
function read<M extends comptime<uint32>>(): uint32 {
    const ring = new Ring<M>();
    const other = ring.copyRow();
    return ring.row.slice(0).count * 10 + other.slice(0).count;
}
export function positive(): uint32 { return read<4>(); }
export function empty(): uint32 { return read<0>(); }