function f<T>(a: T, b: mut<T>): boolean { return true; }
export function g<T>(x: mut<T>): boolean { return f(x, x); }