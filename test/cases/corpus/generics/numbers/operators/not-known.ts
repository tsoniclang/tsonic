function sh<T extends int8 | int16>(x: T, n: uint32): T { return x << n; }
export function run(): int32 { return int32(sh(int8(1), 3)); }