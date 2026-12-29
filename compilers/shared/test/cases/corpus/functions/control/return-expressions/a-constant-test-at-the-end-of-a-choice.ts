export function run(first: boolean): int32 {
    let n: int32 = 1;
    if (first) { n += 1; n *= 5; }
    else if (true) { n += 4; n *= 3; }
    return n;
}