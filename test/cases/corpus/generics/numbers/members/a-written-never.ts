function f<T extends int32 | float64>(x: T): T { return x; }
export function run(): int32 { f<never>(1); return 1; }