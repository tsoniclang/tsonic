function f<N extends comptime<uint32>>(): uint32 {
    const width = N === 0 ? 1 : N;
    return width;
}
export function run(): uint32 { return f<4>(); }