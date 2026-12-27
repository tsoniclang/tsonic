function twice(n: int32): int32 { return n * 2; }
function length<N extends comptime<uint32>>(): uint32 { return N; }

export function first(): uint32 {
    const size = true ? twice(3) : twice(4);
    return length<size>();
}
export function last(): uint32 {
    const size = false ? twice(3) : twice(4);
    return length<size>();
}