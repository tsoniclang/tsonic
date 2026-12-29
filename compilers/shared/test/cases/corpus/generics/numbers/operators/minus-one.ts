function f<T extends int8 | float32>(x: T): T { return x * -1; }
export function run(): int32 { return int32(f(int8(5))); }