function f<T extends int32 | float64>(x: T, y: T): T { try { return x / y; } catch { return 7; } }
export function run(): float64[] { return [float64(f(int32(1), 0)), f(1.0, 0.0)]; }