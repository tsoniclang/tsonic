function bump(n: mut<int32>): int32 {
    n += 10;
    return 1;
}

export function run(): boolean {
    let n: int32 = 0;
    return n < bump(n);
}
