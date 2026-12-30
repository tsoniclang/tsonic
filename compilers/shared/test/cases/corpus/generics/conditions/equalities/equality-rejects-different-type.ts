function same<X, V extends X>(value: X): int32 {
    return 7;
}
export function run(): int32 {
    same<int32, string>(1);
    return 0;
}
