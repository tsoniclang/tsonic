export function g<T extends int32 | float64>(x: T): void {}
export function f(x: never): void { g(x); }