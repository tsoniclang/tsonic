export function run(n: uint32): int32 {
    const negative: int64 = -9223372036854775808;
    return int32(negative >>> n);
}