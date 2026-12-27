function f<T extends int32 | float64>(x: T): T { let a: T = 0; a = x + 1; return 1 + a; }
export function run(): float64[] { return [f(0.5), float64(f(int32(2)))]; }