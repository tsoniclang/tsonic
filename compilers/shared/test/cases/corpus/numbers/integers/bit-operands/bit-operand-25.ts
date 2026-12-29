function g(x: uint32): uint32 { return x; }
export function f(b: boolean): uint32 { return g((b ? 1 : 0) | 2); }