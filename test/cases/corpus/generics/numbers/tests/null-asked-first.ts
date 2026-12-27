function f<T extends int32 | float64>(x: T | null): T { if (x === null) return 0; return x + 1; }
export function run(): float64 { return f(1.5); }