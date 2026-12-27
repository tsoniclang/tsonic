function* digits(stop: owned<int32>): Sequence<int32> {
    const items: int32[] = [1, 2, 3, 4];
    for (const i of items) {
        const digit = i;
        if (digit === 2) continue;
        if (stop === 0) break;
        yield digit;
        if (digit === stop) break;
        if (digit === 3) continue;
        yield 7;
    }
}
export function run(stop: int32): int32 {
    let n: int32 = 0;
    for (const digit of digits(stop)) n = n * 10 + digit;
    return n;
}