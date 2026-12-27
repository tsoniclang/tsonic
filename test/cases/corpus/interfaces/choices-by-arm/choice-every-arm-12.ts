interface S { area(): int32; }
class A implements S { area(): int32 { return 1; } }
class N {}
function t<T>(s: A | N | T, x: T): int32 { return 1; }
export function f(b: boolean): int32 { return t(b ? new A() : new N(), true); }