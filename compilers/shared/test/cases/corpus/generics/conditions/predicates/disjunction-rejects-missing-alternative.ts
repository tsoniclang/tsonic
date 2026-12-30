function accept<T extends int32 | string>(): int32 {
    return 1;
}
function narrow<Y extends int32 | float64>(): int32 {
    return accept<Y>();
}
export function run(): int32 {
    return narrow<int32>();
}
