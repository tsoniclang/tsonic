function length<N extends comptime<uint32>>(): uint32 { return N; }

class Ring<N extends comptime<uint32>> {
    static readonly stride: uint32 = 4;
    read(): uint32 { return Ring.stride + N; }
}
export function first(): uint32 { return length<Ring.stride>(); }
export function more(): uint32 { return new Ring<6>().read(); }