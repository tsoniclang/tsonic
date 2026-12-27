function width<N extends comptime<uint32>>(): uint32 {
    const root = N + 1;
    const saved = root;
    const old = move(root);
    return new int32[saved]().slice(0).count;
}
export function run(): uint32 { return width<4>(); }