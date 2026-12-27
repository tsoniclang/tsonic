class Ring<N extends comptime<uint32>> {
    static readonly width = N * 2;
    buffer(): int32[Ring.width] { return new int32[Ring.width](); }
    read(a: int32[Ring.width]): uint32 { return a.slice(0).count; }
}
function read<N extends comptime<uint32>>(): uint32 {
    const item = new Ring<N>();
    const row = item.buffer();
    return item.read(row);
}
export function positive(): uint32 { return read<4>() + read<2>(); }
export function empty(): uint32 { return read<0>(); }