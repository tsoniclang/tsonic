type Id<X> = X;
type Apply<F extends typefn<1>, X> = F<X>;
type Other<X> = Apply<Id, X>;
type N = Apply<Other, int32> | float64;
function twice<T extends N>(x: T): T { return x + x; }
export function run(): float64[] { return [float64(twice(int32(3))), twice(1.5)]; }