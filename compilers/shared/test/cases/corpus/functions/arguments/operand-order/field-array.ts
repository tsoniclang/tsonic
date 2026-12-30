function bump(n: mut<int32>): int32 {
    n += 10;
    return 1;
}
export function run(): int32 {
    let obj: { n: int32 } = { n: 1 };
    const xs2: int32[2] = [obj.n, bump(obj.n)];
    return xs2[0] * 10 + xs2[1];
}
