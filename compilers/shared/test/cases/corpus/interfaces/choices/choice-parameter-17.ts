interface S { area(): int32; }
class A implements S { area(): int32 { return 1; } }
class B implements S { area(): int32 { return 2; } }
function t(s: S, r: S): int32 { return 1; }
function t(s: S, r: int32): int32 { return 2; }
export function f(b: boolean): int32 { return t(b ? new A() : new B(), b ? new B() : new A()); }