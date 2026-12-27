function length<N extends comptime<uint32>>(): uint32 { return N; }
function fit<N extends comptime<uint32>>(a: int32[N], b: int32[N]): uint32 { return N; }

function rows<N extends comptime<uint32>>(): uint32 {
    const size = N * 2;
    const a: int32[size] = new int32[size]();
    const b = new int32[size]();
    return fit(a, b) + length<size>();
}
export function small(): uint32 { return rows<0>(); }
export function large(): uint32 { return rows<5>(); }