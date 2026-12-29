function length<N extends comptime<uint32>>(): uint32 { return N; }

class Tiny {}
class Full {}
function dimension(size: Tiny | Full): int32 {
    switch (size) {
        case is<Tiny>: return 1;
        case is<Full>: return 7;
    }
}
export function small(): uint32 {
    const size = dimension(new Tiny());
    return length<size>();
}
export function large(): uint32 {
    const size = dimension(new Full());
    return length<size>();
}