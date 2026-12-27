function length<N extends comptime<uint32>>(): uint32 { return N; }

function widened<N extends comptime<int16>>(): uint32 {
    const size = N + 1;
    const words: int32[size] = new int32[size]();
    return words.slice(0).count + length<size>();
}
export function empty(): uint32 { return widened<-1>(); }
export function some(): uint32 { return widened<2>(); }