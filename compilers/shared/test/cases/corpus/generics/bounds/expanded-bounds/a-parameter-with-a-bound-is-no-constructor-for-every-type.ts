type Id<X> = X;
type Apply<F extends typefn<1>, X> = F<X>;
type Num<X extends int32 | float64> = X;
type N = Apply<Num, int32> | float64;
function f<T extends N>(x: T): void { }