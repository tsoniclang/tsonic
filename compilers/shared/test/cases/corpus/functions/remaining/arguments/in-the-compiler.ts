function sum(...values: Slice<int32>): int32 { let total = 0; for (const v of values) total += v; return total; }
const n: int32 = sum(1, 2);
export function run(): int32 { return n; }