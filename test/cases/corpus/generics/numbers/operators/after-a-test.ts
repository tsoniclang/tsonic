function f<T extends int32 | float64>(x: T): T { if (is<int32>(x)) return 1; return 0; }
export function run(): float64[] { return [float64(f(int32(5))), f(5.0)]; }