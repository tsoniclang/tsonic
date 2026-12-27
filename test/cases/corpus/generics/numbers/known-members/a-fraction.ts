function f<T>(x: T | uint8): T { throw new Error("x"); }
export function g(): float64 { return f(0.5); }