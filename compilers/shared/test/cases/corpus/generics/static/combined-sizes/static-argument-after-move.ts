function size<N extends comptime<uint32>>(): uint32 { return N; }
function width<N extends comptime<uint32>>(): uint32 {
    const root = N + 1;
    const old = move(root);
    return size<root>();
}
export function run(): uint32 { return width<4>(); }