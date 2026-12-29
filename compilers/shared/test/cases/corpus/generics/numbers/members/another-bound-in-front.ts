type N = int32 | float64;
function f<T extends Clone & N>(x: T): T { return x; }