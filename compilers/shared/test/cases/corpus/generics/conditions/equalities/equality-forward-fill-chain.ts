function chain<A, B extends A, C extends B>(value: A): int32 {
    return 9;
}
export function run(): int32 {
    return chain<int32>(9);
}
