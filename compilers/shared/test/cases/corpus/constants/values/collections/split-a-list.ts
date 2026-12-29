function pair(items: int32[]): int32 {
    const [left, right] = items.split(1);
    return left[0] * 10 + right[0];
}
const result = pair([3, 4]);
export function run(): int32 { return result; }