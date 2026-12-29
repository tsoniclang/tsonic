class V<T extends int32 | uint32> { }
type S<F extends typefn<[int32 | float64]>> = F<int32>;
export function f(x: S<V>): void { }