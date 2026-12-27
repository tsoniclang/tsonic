class Ring<N extends comptime<uint32>> {
    static readonly x: uint32 = N + Ring.y;
    static readonly y: uint32 = Ring.x;
    create(): uint8[Ring.x] { return new uint8[Ring.x](); }
}
export function bad(): uint32 { const a = new Ring<2>().create(); return a.slice(0).count; }