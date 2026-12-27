interface S { area(): int32; }
class A implements S { area(): int32 { return 1; } }
class B implements S { area(): int32 { return 2; } }
function t(s: S, n: int32): int32 { return 1; }
function t(s: S, n: boolean): int32 { return 2; }
export function f(b: boolean): int32 { return t(b ? new A() : new B(), true); }