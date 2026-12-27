function put<T extends ImplicitlyCopyable>(xs: T[], x: T): origins<T, xs> { return xs[0]; }
export function run(): int64 { const big: int64 = 1; return put([4000000000, 2], big); }