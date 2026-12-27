interface S { area(): int32; }
interface R { read(): int32; }
class A implements S { area(): int32 { return 1; } }
class N {}
function t(s: R): int32 { return 1; }
function t(s: N): int32 { return 2; }
export function f(b: boolean): int32 { return t(b ? new A() : new A()); }