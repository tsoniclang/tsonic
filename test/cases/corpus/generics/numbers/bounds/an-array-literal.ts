function sum<T extends int32 | float64>(xs: T[]): T { let total: T = 0; for (const x of xs) total += x; return total; }
export function run(): int32 { return sum([1, 2]); }