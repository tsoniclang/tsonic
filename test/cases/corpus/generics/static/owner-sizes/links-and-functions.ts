function length<N extends comptime<uint32>>(): uint32 { return N; }

const margin: int32 = 3;
function twice(n: int32): int32 { return n * 2; }
class Packet<N extends comptime<int32>> {
    static readonly size = twice(Packet.span) + margin;
    private static readonly span: int32 = N + 1;
    create(): uint8[Packet.size] { return new uint8[Packet.size](); }
    count(): uint32 { return length<Packet.size>(); }
}
export function first(): uint32 {
    const p = new Packet<0>();
    const a: uint8[5] = p.create();
    return a.slice(0).count + p.count();
}
export function second(): uint32 {
    const p = new Packet<2>();
    const a: uint8[9] = p.create();
    return a.slice(0).count + p.count();
}