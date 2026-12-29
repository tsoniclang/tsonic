function scale<N extends comptime<uint32>>(a: int32[N], by: int32): int32 {
    let value = a[N - 1];
    value <<= N - 1;
    return value / by;
}
export function run(by: int32): int32 {
    const n = uint32(2);
    const a: int32[n] = [5, 21];
    return scale<n>(a, by);
}