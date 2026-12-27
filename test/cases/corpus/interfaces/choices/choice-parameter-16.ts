interface S { area(): int32; }
class A implements S { area(): int32 { return 1; } }
class B implements S { area(): int32 { return 2; } }
class Q { constructor(s: S) {} }
export function f(b: boolean): void { const q = new Q(b ? new A() : new B()); }