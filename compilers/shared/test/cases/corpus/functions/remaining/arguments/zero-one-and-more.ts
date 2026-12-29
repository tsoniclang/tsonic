function sum(...values: Slice<int32>): int32 { let total = 0; for (const v of values) total += v; return total; }
export function run(): int32 { return sum() * 100 + sum(1) * 10 + sum(1, 2, 3); }