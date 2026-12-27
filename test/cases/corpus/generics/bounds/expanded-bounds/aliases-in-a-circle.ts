type A = B | int32;
type B = A | float64;
function f<T extends A>(x: T): void { }