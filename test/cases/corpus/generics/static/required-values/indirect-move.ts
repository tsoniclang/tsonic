function length<N extends comptime<uint32>>(): uint32 { return N; }

export function read(x: uint32): uint32 {
    const size: uint32 = 2;
    const width = size;
    const old = move(size);
    return length<width>() + old + x;
}