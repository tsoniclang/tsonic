export function run(n: uint8): int32 {
    const width: uint32 = 7;
    let value: uint8 = n;
    value <<= width.clone();
    return int32(value);
}