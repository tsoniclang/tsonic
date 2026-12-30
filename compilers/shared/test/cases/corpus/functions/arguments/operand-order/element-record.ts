function bump(n: mut<int32>): int32 {
    n += 10;
    return 1;
}
export function run(): int32 {
    let xs: int32[2] = [1, 2];
    const pair: { a: int32; b: int32 } = { a: xs[0], b: bump(xs[0]) };
    return pair.a * 10 + pair.b;
}
