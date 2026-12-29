class Box<N extends comptime<uint32>> {
    readonly data: int32[Box.width];
    constructor(data: owned<int32[Box.width]>) { this.data = move(data); }
    static readonly width: uint32 = N * 2;
    read(i: uint32): int32 { return this.data[i]; }
}
export function pick(i: uint32): int32 {
    const small = new Box<1>([4, 5]);
    const large = new Box<2>([1, 2, 3, 4]);
    return small.read(i) * 10 + large.read(i + 2);
}