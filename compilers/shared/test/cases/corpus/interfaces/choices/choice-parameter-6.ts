interface S { area(): int32; }
class A implements S { area(): int32 { return 1; } }
class B implements S { area(): int32 { return 2; } }
function g(): A | null { return null; }
function t(s: S): int32 { return 1; }
function t(s: int32): int32 { return 2; }
export function f(): int32 { return t(g() ?? new B()); }