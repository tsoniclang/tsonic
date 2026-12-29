interface S { area(): int32; }
class A implements S { area(): int32 { return 1; } }
function t(s: S | null): int32 { return 1; }
function t(s: S | int32 | null): int32 { return 2; }
export function f(b: boolean): int32 { return t(b ? new A() : null); }