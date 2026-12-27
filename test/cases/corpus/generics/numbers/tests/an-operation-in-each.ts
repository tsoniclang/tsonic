function f<T extends int32 | float64>(x: T, y: T): T { switch (x) { case is<int32>: return x / y; case is<float64>: return x * y; } }
export function run(): float64 { return f(1.5, 2.0); }