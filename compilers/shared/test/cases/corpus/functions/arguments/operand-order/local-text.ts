function bump(n: mut<int32>): int32 {
    n += 10;
    return 1;
}

export function run(): string {
    let n: int32 = 1;
    return `${n} ${bump(n)}`;
}
