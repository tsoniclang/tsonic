function put<T extends ImplicitlyCopyable>(xs: T[], ys: T[]): origins<T, xs> { return xs[0]; }
export function run(): float64 { const y: float64 = 1.5; return put([1], [2, y]) / 2; }