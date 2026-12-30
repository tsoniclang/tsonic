function choose<T extends int16 | int32>(x: T): T {
    return (is<int16>(x) || x > 0) ? x : -x;
}

export function run(): int32 {
    return int32(choose<int16>(-3)) + choose<int32>(-5) + choose<int32>(7);
}
