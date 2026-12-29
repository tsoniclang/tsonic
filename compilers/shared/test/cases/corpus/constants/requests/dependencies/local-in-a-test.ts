export function run(): int32 {
    const ready = (x: int32): boolean => x === 9;
    if (ready(9)) return 1;
    return 2;
}