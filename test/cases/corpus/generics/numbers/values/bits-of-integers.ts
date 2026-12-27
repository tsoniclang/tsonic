function f<T extends int8 | int32>(x: T, y: T): T { return x & y | x ^ y; }
export function run(): int32[] { return [f(int32(12), 10), int32(f(int8(5), 3))]; }