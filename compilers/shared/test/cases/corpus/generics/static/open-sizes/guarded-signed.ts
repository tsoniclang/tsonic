function total<N extends comptime<int32>>(): int32 {
    if (N === 0) return 0;
    const size = N - 1;
    return N + total<size>();
}
export function run(): int32 { return total<4>(); }
export function empty(): int32 { return total<0>(); }