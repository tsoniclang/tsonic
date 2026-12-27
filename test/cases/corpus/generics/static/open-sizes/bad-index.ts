function first<N extends comptime<uint32>>(): int32 {
    const size = N * 2;
    const row = new int32[size]();
    return row[1];
}
export function run(): int32 { return first<1>() + first<0>(); }