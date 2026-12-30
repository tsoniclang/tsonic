function bump(n: mut<int32>): int32 {
    n += 10;
    return 1;
}
export function run(): string {
    let obj: { n: int32 } = { n: 1 };
    return `${obj.n} ${bump(obj.n)}`;
}
