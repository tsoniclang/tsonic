function twice(n: int32): int32 { return n * 2; }
function length<N extends comptime<uint32>>(): uint32 { return N; }

function bad(): int32 { throw new Error("bad width"); }
export function read(): uint32 {
    if (true) return 3;
    const size = twice(bad());
    return length<size>();
}