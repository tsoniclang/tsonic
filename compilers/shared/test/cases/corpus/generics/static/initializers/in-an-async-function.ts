function twice(n: int32): int32 { return n * 2; }
function length<N extends comptime<uint32>>(): uint32 { return N; }

export async function read(n: uint32): Task<uint32> {
    const size = false ? twice(3) : twice(4);
    return length<size>() + n;
}