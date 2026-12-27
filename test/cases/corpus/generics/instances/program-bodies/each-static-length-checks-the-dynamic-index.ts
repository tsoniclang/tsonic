function item<N extends comptime<uint32>>(a: int32[N], i: uint32): int32 {
    return a[0] + a[i];
}
export function run(small: boolean, i: uint32): int32 {
    if (small) return item<1>([10], i);
    return item<2>([12, 30], i);
}