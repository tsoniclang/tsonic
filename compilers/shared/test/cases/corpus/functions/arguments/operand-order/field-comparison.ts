function bump(n: mut<int32>): int32 {
    n += 10;
    return 1;
}
export function run(): boolean {
    let obj: { n: int32 } = { n: 0 };
    return obj.n < bump(obj.n);
}
