type Id<X> = X;
type Twice<F extends typefn<1>, X> = F<F<X>>;
type N = Twice<Id, int32> | float64;
function twice<T extends N>(x: T): T { return x + x; }
export function run(): float64[] { return [float64(twice(int32(3))), twice(1.5)]; }