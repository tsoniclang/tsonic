export function run(): int32 {
    const again = comptime(2 > 3);
    let n = 0;
    do { n += 3; } while (again);
    return n;
}