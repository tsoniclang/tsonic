function sh<T extends int8 | int16>(x: T): T { return x << 8; }
export function run(): int32 { return int32(sh(int8(100))); }