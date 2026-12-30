function accept<T extends float64 | int32 | string>(): int32 {
    return 11;
}
function widen<T extends int32 | float64>(): int32 {
    return accept<T>();
}
export function run(): int32 {
    return widen<int32>() + widen<float64>();
}
