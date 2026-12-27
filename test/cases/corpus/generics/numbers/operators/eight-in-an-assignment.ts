function sh<T extends int8 | int16>(x: T): T { let y = x; y <<= 8; return y; }
export function run(): int32 { return 1; }