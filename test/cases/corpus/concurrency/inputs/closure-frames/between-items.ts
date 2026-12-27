function* items(n: owned<int32>): Sequence<int32> {
    const g = move((): int32 => n);
    yield 1;
    yield g();
}
export function run(n: int32): int32 {
    let sum: int32 = 0;
    for (const item of items(n)) sum += item;
    return sum;
}