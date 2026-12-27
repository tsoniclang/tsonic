function first<T extends ImplicitlyCopyable>(xs: T[]): T { return xs[0]; }
export function run(): float64 { return first([1, 2.5]) / 2; }