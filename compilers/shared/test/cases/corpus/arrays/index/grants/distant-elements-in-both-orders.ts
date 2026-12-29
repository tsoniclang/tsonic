function advance(left: mut<int32>, right: mut<int32>): void { left += 1; right += 10; }
export function run(): int32 {
    let values = new int32[65536]();
    advance(values[2], values[65000]);
    const prior = values[2] * 100 + values[65000];
    advance(values[65000], values[2]);
    return prior * 10000 + values[2] * 100 + values[65000];
}