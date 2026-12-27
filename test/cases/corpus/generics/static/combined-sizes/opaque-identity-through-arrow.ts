function width<N extends comptime<uint32>>(): uint32 {
    const x = N + 2;
    const f = (a: int32[x]): uint32 => a.slice(0).count;
    const row = new int32[x]();
    return f(row);
}
export function run(): uint32 { return width<10>(); }