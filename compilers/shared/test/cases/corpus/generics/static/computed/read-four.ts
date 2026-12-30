function size<N extends comptime<uint32>>(): uint32 {
    return N;
}
export function run(read: () => uint32): uint32 {
    const n = read();
    return size<n>();
}
