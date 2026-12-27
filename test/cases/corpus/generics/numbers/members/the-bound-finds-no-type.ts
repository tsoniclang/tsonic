function sum<T extends float32 | float64>(xs: T[]): T { let t: T = 0; for (const x of xs) t += x; return t; }
export function run(): float64 { return float64(sum([1, 2])); }