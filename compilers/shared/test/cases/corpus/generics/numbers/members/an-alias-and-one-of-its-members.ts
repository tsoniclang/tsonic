type N = int32 | float64;
function f<T extends N | int32>(x: T): T { return x + 1; }
export function run(): float64[] { return [f(1.5), float64(f(int32(2)))]; }