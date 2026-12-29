function g<T extends int32 | float64 | int8>(x: T): T { return x + 1; }
function f<T extends int32 | float64>(x: T): T { return g(x); }
export function run(): float64 { return f(1.5); }