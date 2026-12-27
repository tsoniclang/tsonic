function f(a: int32 | string, b: mut<int32>): int32 { b = 9; return is<int32>(a) ? a : 0; }
export function run(): int32 { let n: int32 = 1; return f(n, n) * 10 + n; }