export function run(c: boolean): int32 {
    let i: int32 = 0;
    for (; i < 2; i += 1) { if (c) break; else continue; }
    return i;
}