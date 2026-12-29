class A { private static f(n: int32): int32 { return 1; } private static f(s: string): int32 { return 2; } }
export function f(): int32 { return A.f(1); }