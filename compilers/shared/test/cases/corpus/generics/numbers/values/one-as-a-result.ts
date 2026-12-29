function f<T extends int32 | float64>(x: T): T { return 1; }
export function run(): float64[] { return [f(0.5), float64(f(int32(2)))]; }