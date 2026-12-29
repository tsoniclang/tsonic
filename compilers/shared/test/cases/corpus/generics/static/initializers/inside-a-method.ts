function twice(n: int32): int32 { return n * 2; }
function length<N extends comptime<uint32>>(): uint32 { return N; }

class Tile<N extends comptime<int32>> {
    count(): uint32 {
        const size = N === 0 ? twice(1) : twice(N);
        return length<size>();
    }
}
export function empty(): uint32 { return new Tile<0>().count(); }
export function full(): uint32 { return new Tile<7>().count(); }