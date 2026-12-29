function twice(n: int32): int32 { return n * 2; }
function length<N extends comptime<uint32>>(): uint32 { return N; }

function bad(): int32 { throw new Error("not selected"); }
export function left(): uint32 {
    const size = true ? (false ? bad() : twice(2)) : bad();
    return length<size>();
}
export function right(): uint32 {
    const size = false ? bad() : (true ? twice(5) : bad());
    return length<size>();
}