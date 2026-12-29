interface S { area(): int32; }
class A implements S { area(): int32 { return 1; } }
class B implements S { area(): int32 { return 2; } }
class V { static [operators.add](a: V, b: S): int32 { return 1; } static [operators.add](a: V, b: int32): int32 { return 2; } }
export function f(b: boolean): int32 { return new V() + (b ? new A() : new B()); }