function total<N extends comptime<uint32>>(): uint32 {
    if (N === 0) return 0;
    const size = N === 0 ? uint32(0) : N - 1;
    return N + total<size>();
}
export function run(): uint32 { return total<4>(); }
export function empty(): uint32 { return total<0>(); }