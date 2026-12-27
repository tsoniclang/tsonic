function f(a: int32 | null, b: mut<int32>): int32 { b = 2; return a ?? 7; }
export function run(): int32 { let n: int32 = 1; return f(null, n) * 100 + f(3, n) * 10 + n; }