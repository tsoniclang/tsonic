function use(f: (a: int32, b: mut<int32>) => int32, n: mut<int32>): int32 { return f(n, n); }
export function run(): int32 { let n: int32 = 3; return use((a, b) => { b = 8; return a; }, n) * 10 + n; }