function twice(n: int32): int32 { return n * 2; }
function length<N extends comptime<uint32>>(): uint32 { return N; }

export function read(n: uint32): uint32 {
    const add = (x: uint32): uint32 => {
        const size = true ? twice(3) : twice(4);
        return length<size>() + x;
    };
    return add(n);
}