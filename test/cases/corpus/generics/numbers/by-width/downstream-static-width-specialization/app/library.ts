export function offset<N extends comptime<uint32>>(): uint32 {
    return comptime(N + 1);
}