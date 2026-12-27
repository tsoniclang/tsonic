interface S { area(): int32; }
class A implements S { area(): int32 { return 1; } }
class B implements S { area(): int32 { return 2; } }
function t<T>(s: mut<S>, n: T): int32 { return 1; }
export function f(b: boolean): int32 { let x = new A(); let y = new B(); return t(b ? x : y, 1); }