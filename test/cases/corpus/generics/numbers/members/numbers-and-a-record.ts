type P = { n: int32 };
function f<T extends int32 | float64 | P>(x: T): T { return x; }