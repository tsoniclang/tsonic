function p<T extends int32 | uint8>(x: T): T { return x ** 2; }
export function run(): int32 { return p<int32>(300) + int32(p<uint8>(20)); }