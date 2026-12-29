function count(n: mut<int32>): int32 { n += 1; return n; }
export function run(): int32 { let n = 0; let x: int32 | null = null; x ??= count(n); x ??= count(n); return x * 10 + n; }