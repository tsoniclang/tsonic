function f<T, U>(x: T, y: T | U[]): int32 { return 1; }
export function g(x: int32[], y: int32[] | string[]): int32 { return f(x, y); }