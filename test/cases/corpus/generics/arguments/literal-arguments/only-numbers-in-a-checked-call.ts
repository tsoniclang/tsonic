function first<T extends ImplicitlyCopyable>(xs: T[]): T { return xs[0]; }
export function run(): int32 { return checked(first([1 + 2, 4])); }