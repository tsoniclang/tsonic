function* bytes(): Sequence<uint8> { yield 0; yield 255; }
export function run(): int32 {
    let total: int32 = 0;
    for (const item of bytes()) total += int32(item);
    return total;
}