function f<T extends int8 | uint8 | float32>(x: T): T { return x + 1; }
export function run(): float64[] { return [float64(f(int8(127))), float64(f(uint8(255))), float64(f(float32(16777216)))]; }