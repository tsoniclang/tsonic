function bump(n: mut<int32>): int32 {
    n += 10;
    return 1;
}
export function run(): string {
    let xs: int32[2] = [1, 2];
    return `${xs[0]} ${bump(xs[0])}`;
}
