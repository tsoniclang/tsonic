function f<T extends int32 | float64>(x: T): T { return x & x; }
export function run(): int32 { return 1; }