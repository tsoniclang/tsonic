function f<T, U>(y: T | U[], x: T): int32 { return 1; }
export function g(x: int32[], y: int32[] | string[]): int32 { return f(y, x); }