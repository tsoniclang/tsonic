type Id<X> = X;
type Apply<F extends typefn<1>, X> = F<X>;
function twice<T extends Apply<Id, int32> | float64>(x: T): T { return x + x; }
export function run(): float64[] { return [float64(twice(int32(3))), twice(1.5)]; }