function f<T extends int8 | uint8 | float32>(x: T): T { return x + 1; }
export function run(): float64[] { return [float64(f(int8(126))), float64(f(uint8(254))), float64(f(float32(16777216)))]; }