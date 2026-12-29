interface S { area(): int32; }
class A implements S { area(): int32 { return 1; } }
function t(s: mut<S>): int32 { return 1; }
function t(s: int32): int32 { return 2; }
export function f(): int32 { let a = new A(); return t(a); }