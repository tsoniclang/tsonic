function first<T extends Copy>(xs: T[]): T { return xs[0]; }
export function run(): int64 { const big: int64 = 5000000000; return first([4000000000, big]); }