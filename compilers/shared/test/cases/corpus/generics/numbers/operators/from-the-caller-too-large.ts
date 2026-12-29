function sh<T extends int8 | int16, N extends comptime<uint32>>(x: T): T { return x << N; }
export function run(): int32 { return int32(sh<int8, 8>(int8(1))); }