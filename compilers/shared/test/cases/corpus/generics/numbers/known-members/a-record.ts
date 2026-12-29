function f<T, U>(x: T, y: T | { v: U }): int32 { return 1; }
export function g(x: { v: int32 }, y: { v: string }): int32 { return f(x, y); }