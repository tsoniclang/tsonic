export function run(n: int32): int32 {
    let items: int32[] = [n, n + 1, n + 2];
    let sum: int32 = 0;
    for (const of of items) {
        sum = sum + of;
    }
    return sum;
}