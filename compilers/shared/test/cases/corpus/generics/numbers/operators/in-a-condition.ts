function f<T extends int32 | float64>(x: T): T { return x > 10 ? 10 : x; }
export function run(): float64[] { return [f(12.5), f(2.5), float64(f(int32(11)))]; }