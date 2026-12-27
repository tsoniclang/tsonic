function number<N extends comptime<int32>>(): int32 { return N; }
function pick<B extends comptime<boolean>, N extends comptime<int32>>(): int32 {
    return B ? number<N>() : number<-7>();
}
export function run(flag: boolean): int32 {
    return flag ? pick<true, 42>() : pick<false, 42>();
}