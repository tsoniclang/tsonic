function bump(n: mut<int32>): int32 {
    n += 10;
    return 1;
}
function observe(n: mut<int32>): int32 {
    return n + bump(n);
}
export function run(): int32 {
    let n: int32 = 1;
    return observe(n);
}
