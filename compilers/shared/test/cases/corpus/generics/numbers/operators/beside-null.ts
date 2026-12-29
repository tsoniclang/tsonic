function f<T extends int32 | float64>(x: T): T | null { if (x > 0) return 3; return null; }
export function run(): float64 { return f(1.5) ?? 0.0; }