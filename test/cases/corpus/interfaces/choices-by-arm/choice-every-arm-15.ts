interface S { area(): int32; }
class A implements S { area(): int32 { return 1; } }
function t<T>(s: S | null, x: T): int32 { return 1; }
export function f(b: boolean): int32 { return t(b ? new A() : null, true); }