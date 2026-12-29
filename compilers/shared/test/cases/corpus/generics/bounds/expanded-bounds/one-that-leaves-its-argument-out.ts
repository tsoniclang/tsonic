type Id<X> = X;
type Apply<F extends typefn<1>, X> = F<X>;
type Real<X> = float64;
type N = Apply<Real, string> | int32;
function twice<T extends N>(x: T): T { return x + x; }
export function run(): float64[] { return [float64(twice(int32(3))), twice(1.5)]; }