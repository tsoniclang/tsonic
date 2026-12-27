function g<T extends ImplicitlyCopyable>(x: T): T { return copy(x); }
export function f(): uint32 { return g(1) | 2; }