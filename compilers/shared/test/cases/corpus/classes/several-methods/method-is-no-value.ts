class A { f(n: int32): int32 { return n; } f(s: string): int32 { return 1; } }
export function f(a: A): void { const g = a.f; }