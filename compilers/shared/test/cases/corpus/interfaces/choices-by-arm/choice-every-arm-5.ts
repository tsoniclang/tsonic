interface S { area(): int32; }
class A implements S { area(): int32 { return 1; } }
class N {}
function t<T>(s: T): int32 { return 1; }
function t<T>(s: T, n: T): int32 { return 2; }
export function f(b: boolean): int32 { return t(b ? new A() : new N()); }