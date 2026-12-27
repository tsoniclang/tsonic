function twice(n: int32): int32 { return n * 2; }
function length<N extends comptime<uint32>>(): uint32 { return N; }

class Spec { static readonly cols: int32 = twice(2); }
class Line<N extends comptime<uint32>> { width(): uint32 { return N; } }
export function create(): uint32 {
    const data: uint8[Spec.cols] = new uint8[Spec.cols]();
    return new Line<Spec.cols>().width() + data.slice(0).count;
}
export function width(): uint32 { return length<Spec.cols>(); }