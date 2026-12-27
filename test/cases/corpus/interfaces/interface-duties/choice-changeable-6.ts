interface S { area(): int32; }
export function f(x: mut<S>): mut<S, x> { return x; }