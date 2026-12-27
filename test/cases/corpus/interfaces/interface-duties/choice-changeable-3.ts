interface S { area(): int32; }
class A implements S { area(): int32 { return 1; } }
class B implements S { area(): int32 { return 2; } }
function t(s: mut<A | B>): int32 { return 1; }
function t(s: int32): int32 { return 2; }
export function f(b: boolean): int32 { let x = new A(); let y = new B(); return t(b ? x : y); }