interface S { area(): int32; }
class N {}
export function f(x: mut<N>): mut<S, x> { return x; }