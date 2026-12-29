function length<N extends comptime<uint32>>(): uint32 { return N; }

export function read(): uint32 {
    const size: uint32 = 2;
    const old = move(size);
    return length<size>() + old;
}