function f<T extends int32 | float64>(x: T): float64 { return float64(-x); }
export function run(): float64[] { return [f(0.0), f(int32(0))]; }