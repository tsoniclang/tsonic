export function run(n: int32): int32 {
    let items: int32[] = [n, n + 1, n + 2];
    for (const item of items) {
        if (item > n) return item + items[0];
    }
    return 0;
}
