type N = float64 | int32;
function g<T extends int32 | float64>(x: T): T { return x * 2; }
function f<T extends N>(x: T): T { return g(x); }
export function run(): float64[] { return [f(1.5), float64(f(int32(2)))]; }