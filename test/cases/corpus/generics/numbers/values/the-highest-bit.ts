function f<T extends int8 | int32>(x: T): T { return x << 7; }
export function run(): int32[] { return [f(int32(1)), int32(f(int8(1)))]; }