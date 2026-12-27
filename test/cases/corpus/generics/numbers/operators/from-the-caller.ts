function sh<T extends int8 | int16, N extends comptime<uint32>>(x: T): T { return x << N; }
export function run(): int32 { return int32(sh<int16, 8>(int16(1))); }