function f<T extends float32 | float64>(x: T, y: T): T { try { return x / y; } catch (e) { } }
export function run(): float64 { return f(1.0, 4.0); }