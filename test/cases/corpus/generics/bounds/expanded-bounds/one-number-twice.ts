type Id<X> = X;
type Apply<F extends typefn<1>, X> = F<X>;
type N = Apply<Id, int32> | int32 | float64 | Id<float64>;
function twice<T extends N>(x: T): T { return x + x; }
export function run(): float64[] { return [float64(twice(int32(3))), twice(1.5)]; }