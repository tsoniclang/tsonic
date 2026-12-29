function all(...f: Slice<(n: int32) => int32>): int32 { let n = 1; for (const g of f) n = g(n); return n; }
export function run(): int32 { return all(n => n + 1, n => n * 5); }