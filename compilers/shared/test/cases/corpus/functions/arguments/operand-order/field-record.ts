function bump(n: mut<int32>): int32 {
    n += 10;
    return 1;
}
export function run(): int32 {
    let obj: { n: int32 } = { n: 1 };
    const pair: { a: int32; b: int32 } = { a: obj.n, b: bump(obj.n) };
    return pair.a * 10 + pair.b;
}
