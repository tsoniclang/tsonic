function g(x: int32): string { return "i"; } function g(x: float64): string { return "f"; }
function f<T extends int32 | float64>(x: T): string { return g(x); }
export function run(): string { return f(1.5); }