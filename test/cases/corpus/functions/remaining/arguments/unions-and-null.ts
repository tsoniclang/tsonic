function some(...v: Slice<int32 | null>): int32 { let n = 0; for (const x of v) n = n * 10 + (x ?? 9); return n; }
export function run(): int32 { return some(1, null, 3); }