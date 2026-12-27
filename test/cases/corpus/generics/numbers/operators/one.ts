function sh<T extends int8 | int16>(x: T): T { return x << 1; }
export function run(): int32 { return int32(sh(int8(100))) + int32(sh(int16(100))) * 1000; }