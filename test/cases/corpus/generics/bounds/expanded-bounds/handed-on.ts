type Id<X> = X;
type Apply<F extends typefn<1>, X> = F<X>;
type Again<F extends typefn<1>, X> = Apply<F, X>;
type N = Again<Id, float64> | Again<Id, int32>;
function twice<T extends N>(x: T): T { return x + x; }
export function run(): float64[] { return [float64(twice(int32(3))), twice(1.5)]; }