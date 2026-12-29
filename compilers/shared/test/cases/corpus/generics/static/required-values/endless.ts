function length<N extends comptime<uint32>>(): uint32 { return N; }

function forever(): uint32 { while (true) {} }
export function read(): uint32 {
    const size = forever();
    return length<size>();
}