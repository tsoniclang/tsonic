type Id<X> = X;
type Apply<F extends typefn<1>, X> = F<X>;
class Box<X> { x: X; constructor(x: owned<X>) { this.x = move(x); } }
type N = Apply<Box, int32> | float64;
function f<T extends N>(x: T): void { }