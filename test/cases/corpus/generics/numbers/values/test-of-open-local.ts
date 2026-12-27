function limit<T extends int8 | uint8>(): T {
    const zero: T = 0; const mask: T = ~zero;
    return mask < zero ? mask >>> 1 : mask;
}
export function run(): int32[] { return [int32(limit<int8>()), int32(limit<uint8>())]; }