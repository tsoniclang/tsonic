function cells(...rows: Slice<int32[2]>): int32 { let n = 0; for (const r of rows) n = n * 100 + r[0] * 10 + r[1]; return n; }
export function run(): int32 { return cells([1, 2], [3, 4]); }