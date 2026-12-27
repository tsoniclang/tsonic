function sum(...values: Slice<int32>): int32 { let total = 0; for (const v of values) total += v; return total; }
export function run(): int32 { const l: int32[] = [1]; return sum(...l, 1); }