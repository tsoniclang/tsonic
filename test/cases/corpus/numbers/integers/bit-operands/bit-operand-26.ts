function g(x: uint32): uint32 { return x; }
function g(x: string): uint32 { return 1; }
export function f(b: boolean): uint32 { return g((b ? 1 : 0) | 2); }