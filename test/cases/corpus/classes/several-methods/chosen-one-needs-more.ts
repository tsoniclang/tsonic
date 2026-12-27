class A { n: int32; constructor() { this.n = 0; } f(): int32 { return this.n; } f(this: mut<A>, m: int32): void { this.n = m; } }
export function f(a: A): int32 { return a.f(); }
export function g(a: A): void { a.f(1); }