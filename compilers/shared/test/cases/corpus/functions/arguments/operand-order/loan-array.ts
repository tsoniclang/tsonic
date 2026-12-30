function bump(n: mut<int32>): int32 {
    n += 10;
    return 1;
}
function observe(n: mut<int32>): int32 {
    const xs2: int32[2] = [n, bump(n)];
    return xs2[0] * 10 + xs2[1];
}
export function run(): int32 {
    let n: int32 = 1;
    return observe(n);
}
