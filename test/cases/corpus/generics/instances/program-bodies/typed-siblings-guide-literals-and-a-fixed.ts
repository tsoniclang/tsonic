function narrow<T extends ImplicitlyCopyable>(a: T, b: T): boolean {
    return is<uint8>(a) && is<uint8>(b);
}
function last<T extends ImplicitlyCopyable, N extends comptime<uint32>>(a: T[N]): T {
    return a[N - 1];
}
export function run(value: uint8): int32 {
    if (!narrow(255, value) || !narrow(value, 255)) return -1;
    return last([9, 42]);
}