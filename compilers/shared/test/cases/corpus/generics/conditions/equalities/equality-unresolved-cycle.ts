function cycle<A extends B, B extends A>(): int32 {
    return 1;
}
export function run(): int32 {
    return cycle();
}
