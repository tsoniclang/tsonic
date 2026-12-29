function f<T extends float32 | float64>(x: T): T { return x + 0.1; }
export function run(): float64[] { return [float64(f(float32(0))), f(0.0)]; }