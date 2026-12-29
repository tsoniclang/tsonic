function twice(n: int32): int32 { return n * 2; }
function length<N extends comptime<uint32>>(): uint32 { return N; }

export function read(n: int32): uint32 {
    const size = twice(n);
    return length<size>();
}