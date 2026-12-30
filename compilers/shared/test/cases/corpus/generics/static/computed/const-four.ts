function size<N extends comptime<uint32>>(): uint32 {
    return N;
}
export function run(): uint32 {
    const n = 4;
    return size<n>();
}
