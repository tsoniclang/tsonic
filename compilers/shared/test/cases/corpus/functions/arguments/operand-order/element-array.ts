function bump(n: mut<int32>): int32 {
    n += 10;
    return 1;
}
export function run(): int32 {
    let xs: int32[2] = [1, 2];
    const xs2: int32[2] = [xs[0], bump(xs[0])];
    return xs2[0] * 10 + xs2[1];
}
