function length<N extends comptime<uint32>>(): uint32 { return N; }

export function read(): uint32 {
    let size: uint32 = 2;
    return length<size>();
}