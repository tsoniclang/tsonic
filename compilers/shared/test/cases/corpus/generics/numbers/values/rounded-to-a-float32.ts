function f<T extends int32 | float32>(x: T): T { return 16777217; }
export function run(): float64[] { return [float64(f(float32(1))), float64(f(int32(1)))]; }