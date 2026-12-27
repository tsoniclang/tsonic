class Packet<N extends comptime<uint32>> {
    static readonly dimensions = { shape: { width: N + 1 } };
    make(): int32[Packet.dimensions.shape.width] {
        return new int32[Packet.dimensions.shape.width]();
    }
}
export function empty(): uint32 { const a: int32[1] = new Packet<0>().make(); return a.slice(0).count; }
export function full(): uint32 { const a: int32[8] = new Packet<7>().make(); return a.slice(0).count; }