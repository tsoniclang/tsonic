function last<T extends ImplicitlyCopyable>(xs: T[], other: T): origins<T, xs> { return xs[xs.count - 1]; }
export function run(): int64 { return last([1 + 2, 60 * 60], int64(3)); }