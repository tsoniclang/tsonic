class Packet<N extends comptime<int32>> {
    static readonly width = N - 1;
    make(): uint8[Packet.width] { return new uint8[Packet.width](); }
}
export function bad(): uint32 { const a = new Packet<0>().make(); return a.slice(0).count; }