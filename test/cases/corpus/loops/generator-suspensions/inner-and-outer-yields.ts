function* digits(stop: owned<int32>): Sequence<int32> {
    rows: for (let i: int32 = 1; i < 4; i += 1) {
        yield i;
        for (let j: int32 = 0; j < 2; j += 1) {
            if (i === stop) break rows;
            yield 7;
            continue rows;
        }
    }
}
export function run(stop: int32): int32 {
    let n: int32 = 0;
    for (const digit of digits(stop)) n = n * 10 + digit;
    return n;
}