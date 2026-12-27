interface S { area(): int32; }
class A implements S { area(): int32 { return 1; } }
class B implements S { area(): int32 { return 2; } }
export function f(p: int32): S | null { return p > 0 ? new A() : p > 1 ? null : new B(); }