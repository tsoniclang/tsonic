export function run(): int32 {
    let numbers: int32[] = [7, 8];
    const first = numbers.remove(0);
    return first * 10 + numbers[0];
}