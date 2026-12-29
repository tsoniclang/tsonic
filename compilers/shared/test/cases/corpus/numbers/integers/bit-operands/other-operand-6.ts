function g<T extends Copy>(x: T): T { return x.clone(); }
export function f(): uint32 { return g(1) | 2; }