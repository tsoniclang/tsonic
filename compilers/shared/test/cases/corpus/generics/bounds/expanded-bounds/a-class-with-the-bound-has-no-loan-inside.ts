type Id<X> = X;
type Apply<F extends typefn<1>, X> = F<X>;
type N = Apply<Id, int32> | float64;
class Sum<T extends N> { v: T; constructor(v: T) { this.v = v; } get(): T { return this.v; } }
export function run(): float64[] { return [float64(new Sum<int32>(3).get()), new Sum<float64>(1.5).get()]; }