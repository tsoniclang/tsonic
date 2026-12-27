interface S { area(): int32; }
class A implements S { area(): int32 { return 1; } }
class K implements S { area(): int32 { return 1; } @finish done(this: owned<K>): void {} }
function t(s: owned<S>): int32 { return 1; }
function t(s: int32): int32 { return 2; }
export function f(b: boolean): int32 { return t(b ? new A() : new K()); }