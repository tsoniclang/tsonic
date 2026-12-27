type Two<A, B> = A | B;
export function f<T extends Two<int32, float64>>(x: T): T { return x + 1; }
export function g<T extends Two<int32, int32>>(x: T): T { return x; }