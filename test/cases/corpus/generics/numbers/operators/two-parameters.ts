function f<T extends int32 | float64, U extends int32 | float64>(x: T, y: U): T { return x + y; }
export function run(): int32 { return 1; }