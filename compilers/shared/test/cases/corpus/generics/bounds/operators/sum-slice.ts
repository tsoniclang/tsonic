function sum<T extends Add & Copy>(items: Slice<T>, zero: T): T {
    let total = zero;
    for (const item of items) { total = total + item; }
    return total;
}
export function run(): int32 {
    const items: int32[] = [1, 3, 5];
    return sum<int32>(items, 2);
}
