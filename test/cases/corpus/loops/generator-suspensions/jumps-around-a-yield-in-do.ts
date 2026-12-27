function* digits(stop: owned<int32>): Sequence<int32> {
    let i: int32 = 1;
    do {
        const digit = i;
        i += 1;
        if (digit === 2) continue;
        if (stop === 0) break;
        yield digit;
        if (digit === stop) break;
        if (digit === 3) continue;
        yield 7;
    } while (i < 5);
}
export function run(stop: int32): int32 {
    let n: int32 = 0;
    for (const digit of digits(stop)) n = n * 10 + digit;
    return n;
}