interface S { area(): int32; }
class A implements S { area(): int32 { return 1; } }
export function f(x: mut<A>): mut<S, x> { return x; }