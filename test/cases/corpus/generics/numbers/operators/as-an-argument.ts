function g<T extends int32 | float64>(x: T, y: T): T { return x - y; }
function f<T extends int32 | float64>(x: T): T { return g(x, 1) + g(3, x); }
export function run(): float64 { return f(1.5); }