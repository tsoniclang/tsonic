function f<T>(a: T | null): int32 { return 1; }
function f(a: int32): int32 { return 2; }
function f(a: string, b: int32): int32 { return 3; }
export function run(a: int32): int32 { const b: int32 | null = a > 0 ? a : null; return f(b) * 100 + f(a) * 10 + f("a", a); }