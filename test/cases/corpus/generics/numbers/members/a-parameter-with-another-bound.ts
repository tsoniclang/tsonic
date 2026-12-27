function f<T extends int32 | float64>(x: T): T { return x; }
function g<S extends Copyable>(x: S): S { return f<S>(x); }