function f<T extends int32 | float64>(x: T | null): T { if (is<int32>(x)) return x; return 0; }
export function run(): float64 { return f(1.5); }