interface S { area(): int32; }
class A implements S { area(): int32 { return 1; } }
class B implements S { area(): int32 { return 2; } }
function t<T>(s: S | T, x: T): int32 { return 1; }
export function f(b: boolean): int32 { return t(b ? new A() : new B(), true); }