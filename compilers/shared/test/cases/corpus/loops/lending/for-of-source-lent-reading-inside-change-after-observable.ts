function append(items: mut<int32[]>, value: int32): void {
    items.push(value);
}
export function run(n: int32): int32 {
    let items: int32[] = [n, n + 1];
    let sum: int32 = 0;
    for (const item of items) {
        sum = sum + item + items[0];
    }
    append(items, n + 9);
    return sum + items[2];
}