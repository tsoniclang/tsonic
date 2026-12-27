type N = int32 | float64;
function f<T extends Copyable & N>(x: T): T { return x; }