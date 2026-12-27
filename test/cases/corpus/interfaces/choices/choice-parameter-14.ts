interface S { area(): int32; }
class A implements S { area(): int32 { return 1; } }
class B implements S { area(): int32 { return 2; } }
function t(s: owned<S>): int32 { return 1; }
function t(s: int32): int32 { return 2; }
export function f(b: boolean): int32 { const x = new A(); const y = new B(); return t(b ? move(x) : move(y)); }