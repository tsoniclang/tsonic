function second<T extends ImplicitlyCopyable>(xs: T[2]): T { return xs[1]; }
export function run(): int32 { return second([1, 2, 3]); }