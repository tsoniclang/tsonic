interface S { area(): int32; }
class A implements S { area(): int32 { return 1; } }
class B implements S { area(): int32 { return 2; } }
class A2 implements S { area(): int32 { return 3; } }
export function f(p: int32): S { return p > 0 ? new A() : p > 1 ? new B() : new A2(); }