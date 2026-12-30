function round<T extends uint32 | float32>(): T {
    return T(1.000000059604644775390625000000001);
}
function truncate<T extends uint32 | float32>(): T { return T((+3.7)); }
export function run(): int32 {
    if (round<float32>() <= 1) return -1;
    if (truncate<float32>() !== float32(3.7)) return -2;
    return int32(round<uint32>()) + int32(truncate<uint32>());
}
