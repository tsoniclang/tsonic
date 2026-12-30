function bump(n: mut<int32>): int32 {
    n += 10;
    return 1;
}
function observe(n: mut<int32>): int32 {
    const pair: { a: int32; b: int32 } = { a: n, b: bump(n) };
    return pair.a * 10 + pair.b;
}
export function run(): int32 {
    let n: int32 = 1;
    return observe(n);
}
