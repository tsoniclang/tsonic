function same<X, V extends X>(value: X): int32 {
    return 7;
}
export function run(): int32 {
    return same<int32>(7);
}
