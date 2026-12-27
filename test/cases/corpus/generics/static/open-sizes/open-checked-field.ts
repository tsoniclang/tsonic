function length<N extends comptime<uint32>>(): uint32 { return N; }

function apply<N extends comptime<uint32>>(): uint32 {
    const item = { row: { length: N + 1 }, offset: N * 2 };
    const words: int32[item.row.length] = new int32[item.row.length]();
    return words.slice(0).count + length<item.offset>();
}
export function first(): uint32 { return apply<1>(); }
export function second(): uint32 { return apply<4>(); }