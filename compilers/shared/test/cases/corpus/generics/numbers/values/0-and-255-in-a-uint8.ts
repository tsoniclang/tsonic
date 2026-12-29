function f<T extends uint8 | uint64>(x: T): T { return x > 0 ? 0 : 255; }
export function run(): int32[] { return [int32(f(uint64(0))), int32(f(uint8(0))), int32(f(uint8(1)))]; }