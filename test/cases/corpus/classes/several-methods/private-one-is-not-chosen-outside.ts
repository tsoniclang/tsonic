class A { private f(n: int32): int32 { return 1; } f(s: string): int32 { return 2; } }
export function f(a: A): int32 { return a.f(1); }