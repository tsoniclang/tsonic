function twice(n: int32): int32 { return n * 2; }
function length<N extends comptime<uint32>>(): uint32 { return N; }

function bad(): int32 { throw new Error("not selected"); }
export function first(): uint32 {
    const size = true ? twice(3) : bad();
    return length<size>();
}
export function last(): uint32 {
    const size = comptime(false ? bad() : twice(4));
    const bytes = new uint8[comptime(twice(4))]();
    return bytes.slice(0).count + length<size>();
}